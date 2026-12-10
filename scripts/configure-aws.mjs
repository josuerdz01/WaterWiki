import {readFileSync} from 'node:fs';
import {awsCommand} from './aws-cli.mjs';

const args = process.argv.slice(2);
const value = flag => args.includes(flag) ? args[args.indexOf(flag) + 1] : undefined;
if (value('--env-file')) process.loadEnvFile(value('--env-file'));
const state = JSON.parse(readFileSync('.aws-deploy.json', 'utf8'));
function aws(service, operation, input) {
  return awsCommand(state.region, service, operation, input);
}
try {
  if (!state.outputs?.OpenAISecretArn) throw new Error('Run deploy-aws.mjs --status after the stack completes.');
  if (process.env.OPENAI_API_KEY) {
    aws('secretsmanager', 'put-secret-value', {SecretId: state.outputs.OpenAISecretArn, SecretString: JSON.stringify({apiKey: process.env.OPENAI_API_KEY})});
    console.log('OpenAI key transferred to AWS Secrets Manager. Its value was not printed or saved to Git.');
  }
  let mapsKey = process.env.VITE_GOOGLE_MAPS_API_KEY;
  if (value('--maps-config')) mapsKey = JSON.parse(readFileSync(value('--maps-config'), 'utf8')).apiKey;
  if (state.appId && mapsKey) {
    const {branch} = aws('amplify', 'get-branch', {appId: state.appId, branchName: state.branchName});
    aws('amplify', 'update-branch', {appId: state.appId, branchName: state.branchName, environmentVariables: {...branch.environmentVariables, VITE_GOOGLE_MAPS_API_KEY: mapsKey}});
    console.log('Google Maps browser key configured on the production branch. Redeploy to apply.');
  } else if (mapsKey) console.log('Maps key found; provision hosting before applying it.');
  if (!process.env.OPENAI_API_KEY && !mapsKey) throw new Error('Provide OPENAI_API_KEY / VITE_GOOGLE_MAPS_API_KEY or a local env file.');
} catch (error) { console.error(error.message); process.exitCode = 1; }
