import {readFileSync, writeFileSync, existsSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {awsCommand} from './aws-cli.mjs';

const region = process.env.WATERWIKI_REGION || 'us-east-1';
const stackName = process.env.WATERWIKI_STACK || 'waterwiki-production';
const branchName = process.env.WATERWIKI_BRANCH || 'feature/aws-amplify';
const statePath = '.aws-deploy.json';
let state = existsSync(statePath) ? JSON.parse(readFileSync(statePath, 'utf8')) : {};
function save() { writeFileSync(statePath, JSON.stringify(state, null, 2) + '\n', {mode: 0o600}); }
function aws(service, operation, input = {}) {
  return awsCommand(region, service, operation, input);
}
function git(...args) {
  const result = spawnSync('git', args, {encoding: 'utf8'});
  if (result.status !== 0) throw new Error('Git check failed: ' + result.stderr.trim());
  return result.stdout.trim();
}
const action = process.argv[2];
if (!['--provision', '--hosting', '--status', '--redeploy'].includes(action)) {
  console.log('Usage: node scripts/deploy-aws.mjs --provision | --hosting | --status | --redeploy');
  process.exit(0);
}
try {
  const identity = aws('sts', 'get-caller-identity');
  if (state.account && state.account !== identity.Account) throw new Error('AWS account differs from the saved deployment.');
  state.account = identity.Account; state.region = region; state.stackName = stackName; save();
  if (action === '--provision') {
    const TemplateBody = readFileSync('infra/aws-resources.json', 'utf8');
    aws('cloudformation', 'validate-template', {TemplateBody});
    let stack;
    try { stack = aws('cloudformation', 'describe-stacks', {StackName: stackName}).Stacks[0]; }
    catch (error) { if (!error.message.includes('does not exist')) throw error; }
    if (stack) {
      console.log(`Stack ${stackName}: ${stack.StackStatus}. Existing infrastructure was preserved.`);
    } else {
      const result = aws('cloudformation', 'create-stack', {StackName: stackName, TemplateBody, Capabilities: ['CAPABILITY_IAM'], Tags: [{Key: 'Project', Value: 'WaterWiki'}]});
      state.stackId = result.StackId; save(); console.log(`Creating stack ${stackName}. Run --status for progress.`);
    }
  } else {
    const stack = aws('cloudformation', 'describe-stacks', {StackName: stackName}).Stacks[0];
    console.log(`Stack ${stackName}: ${stack.StackStatus}`);
    if (stack.StackStatus !== 'CREATE_COMPLETE' && stack.StackStatus !== 'UPDATE_COMPLETE') process.exit(0);
    const outputs = Object.fromEntries((stack.Outputs || []).map(x => [x.OutputKey, x.OutputValue]));
    state.outputs = outputs; save();
    if (action === '--hosting') {
      const remoteCommit = git('ls-remote', 'origin', `refs/heads/${branchName}`).split(/\s/)[0];
      if (remoteCommit !== git('rev-parse', 'HEAD')) throw new Error(`Push the tested commit to ${branchName} before provisioning hosting.`);
      const env = {WATERWIKI_REGION: region, WATERWIKI_REPORTS_TABLE: outputs.ReportsTable, WATERWIKI_PENDING_TABLE: outputs.PendingTable, WATERWIKI_PHOTO_BUCKET: outputs.PhotoBucket, WATERWIKI_OPENAI_SECRET_ARN: outputs.OpenAISecretArn, WATERWIKI_DAILY_AI_LIMIT: '100', OPENAI_MODEL: 'gpt-4.1-mini', OPENAI_VISION_MODEL: 'gpt-5.4-mini'};
      if (process.env.VITE_GOOGLE_MAPS_API_KEY) env.VITE_GOOGLE_MAPS_API_KEY = process.env.VITE_GOOGLE_MAPS_API_KEY;
      let app;
      if (state.appId) app = aws('amplify', 'get-app', {appId: state.appId}).app;
      else {
        let token = process.env.AMPLIFY_GITHUB_ACCESS_TOKEN;
        if (!token) {
          const result = spawnSync('gh', ['auth', 'token', '--hostname', 'github.com'], {encoding: 'utf8'});
          if (result.status !== 0) throw new Error('Sign in locally with gh auth login first.');
          token = result.stdout.trim();
        }
        app = aws('amplify', 'create-app', {name: 'WaterWiki', repository: 'https://github.com/josuerdz01/WaterWiki', accessToken: token, platform: 'WEB_COMPUTE', iamServiceRoleArn: outputs.BuildRoleArn, enableAutoBranchCreation: false, enableBranchAutoBuild: false, buildSpec: readFileSync('amplify.yml', 'utf8'), environmentVariables: env}).app;
        state.appId = app.appId; save();
      }
      const publicOrigin = `https://${branchName.replace(/[^a-zA-Z0-9-]/g, '-')}.${app.defaultDomain}`;
      state.publicOrigin = publicOrigin; state.branchName = branchName; save();
      env.WATERWIKI_PUBLIC_ORIGIN = publicOrigin;
      let branch;
      try { branch = aws('amplify', 'get-branch', {appId: app.appId, branchName}).branch; }
      catch (error) { if (!error.message.includes('NotFoundException')) throw error; }
      if (branch) aws('amplify', 'update-branch', {appId: app.appId, branchName, computeRoleArn: outputs.ComputeRoleArn, environmentVariables: {...branch.environmentVariables, ...env}, enableAutoBuild: true});
      else aws('amplify', 'create-branch', {appId: app.appId, branchName, stage: 'PRODUCTION', framework: 'Web', computeRoleArn: outputs.ComputeRoleArn, environmentVariables: env, enableAutoBuild: true, enablePullRequestPreview: false});
      const job = aws('amplify', 'start-job', {appId: app.appId, branchName, jobType: 'RELEASE'}).jobSummary;
      state.jobId = job.jobId; save(); console.log(`Build ${job.jobId}: ${job.status}. URL: ${publicOrigin}`);
    } else if (action === '--redeploy') {
      if (!state.appId || !state.branchName) throw new Error('Hosting has not been provisioned.');
      const job = aws('amplify', 'start-job', {appId: state.appId, branchName: state.branchName, jobType: 'RELEASE'}).jobSummary;
      state.jobId = job.jobId; save(); console.log(`Build ${job.jobId}: ${job.status}`);
    } else if (state.appId && state.jobId) {
      const job = aws('amplify', 'get-job', {appId: state.appId, branchName: state.branchName, jobId: state.jobId}).job;
      console.log(JSON.stringify({url: state.publicOrigin, status: job.summary.status, steps: job.steps.map(s => ({name: s.stepName, status: s.status}))}, null, 2));
    }
  }
} catch (error) { console.error(error.message); process.exitCode = 1; }
