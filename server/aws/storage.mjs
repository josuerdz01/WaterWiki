import {DynamoDBClient} from '@aws-sdk/client-dynamodb';
import {DynamoDBDocumentClient, QueryCommand, GetCommand, PutCommand, TransactWriteCommand} from '@aws-sdk/lib-dynamodb';
import {S3Client, GetObjectCommand, PutObjectCommand, DeleteObjectCommand, HeadBucketCommand} from '@aws-sdk/client-s3';
import {SecretsManagerClient, GetSecretValueCommand} from '@aws-sdk/client-secrets-manager';
import {ApiError} from '../ai.mjs';

export function createStorage(config, clients = {}) {
  const options = {region: config.region};
  const db = clients.db || DynamoDBDocumentClient.from(new DynamoDBClient(options));
  const s3 = clients.s3 || new S3Client(options);
  const secrets = clients.secrets || new SecretsManagerClient(options);
  const pending = config.pendingTable, reports = config.reportsTable, bucket = config.photoBucket;
  return {
    async check() {
      await Promise.all([
        db.send(new QueryCommand({TableName: reports, IndexName: 'feed', KeyConditionExpression: '#kind = :kind', ExpressionAttributeNames: {'#kind': 'kind'}, ExpressionAttributeValues: {':kind': 'report'}, Limit: 1})),
        db.send(new GetCommand({TableName: pending, Key: {id: 'health'}, ConsistentRead: true})),
        s3.send(new HeadBucketCommand({Bucket: bucket})),
      ]);
    },
    async apiKey() {
      const result = await secrets.send(new GetSecretValueCommand({SecretId: config.openaiSecretArn}));
      try { return JSON.parse(result.SecretString || '{}').apiKey?.trim() || ''; }
      catch { throw new Error('Invalid OpenAI secret format'); }
    },
    async list() {
      let cursor, output = [];
      do {
        const result = await db.send(new QueryCommand({TableName: reports, IndexName: 'feed', KeyConditionExpression: '#kind = :kind', ExpressionAttributeNames: {'#kind': 'kind'}, ExpressionAttributeValues: {':kind': 'report'}, ScanIndexForward: false, ExclusiveStartKey: cursor}));
        output.push(...(result.Items || []).map(item => item.report));
        cursor = result.LastEvaluatedKey;
      } while (cursor);
      return output;
    },
    async ticket(token) {
      return (await db.send(new GetCommand({TableName: pending, Key: {id: `ticket:${token}`}, ConsistentRead: true}))).Item;
    },
    async putTicket(token, hash, analysis, expiresAt) {
      await db.send(new PutCommand({TableName: pending, Item: {id: `ticket:${token}`, hash, analysis, expiresAt}, ConditionExpression: 'attribute_not_exists(id)'}));
    },
    async report(id) {
      return (await db.send(new GetCommand({TableName: reports, Key: {id}, ConsistentRead: true}))).Item;
    },
    async save(report, token, hash, now) {
      try {
        await db.send(new TransactWriteCommand({TransactItems: [
          {Put: {TableName: reports, Item: {id: report.id, kind: 'report', createdAt: report.date, report, photoHash: hash}, ConditionExpression: 'attribute_not_exists(id)'}},
          {Delete: {TableName: pending, Key: {id: `ticket:${token}`}, ConditionExpression: '#hash = :hash AND expiresAt > :now', ExpressionAttributeNames: {'#hash': 'hash'}, ExpressionAttributeValues: {':hash': hash, ':now': now}}},
        ]}));
      } catch (error) {
        if (error.CancellationReasons?.some(reason => reason.Code === 'ConditionalCheckFailed')) throw new ApiError(422, 'El análisis ya se usó o expiró. Vuelve a analizar la foto.');
        throw error;
      }
    },
    async rate(limits, now) {
      try {
        await db.send(new TransactWriteCommand({TransactItems: limits.map(limit => ({Update: {
          TableName: pending, Key: {id: `rate:${limit.id}`},
          UpdateExpression: 'SET expiresAt = :expiry ADD requests :one',
          ConditionExpression: 'attribute_not_exists(requests) OR requests < :limit',
          ExpressionAttributeValues: {':expiry': limit.expiresAt, ':one': 1, ':limit': limit.count},
        }}))}));
      } catch (error) {
        if (error.CancellationReasons?.some(reason => reason.Code === 'ConditionalCheckFailed')) throw new ApiError(429, 'Se alcanzó el límite de consultas. Intenta más tarde.');
        throw error;
      }
    },
    async putPhoto(id, bytes, type) {
      await s3.send(new PutObjectCommand({Bucket: bucket, Key: id, Body: bytes, ContentType: type, ServerSideEncryption: 'AES256', IfNoneMatch: '*'}));
    },
    async deletePhoto(id) { await s3.send(new DeleteObjectCommand({Bucket: bucket, Key: id})); },
    async photo(id) {
      try {
        const item = await s3.send(new GetObjectCommand({Bucket: bucket, Key: id}));
        return {bytes: await item.Body.transformToByteArray(), type: item.ContentType || 'image/jpeg'};
      } catch (error) { if (error.name === 'NoSuchKey') return null; throw error; }
    },
  };
}
