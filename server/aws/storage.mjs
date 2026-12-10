import {DynamoDBClient} from '@aws-sdk/client-dynamodb';
import {DynamoDBDocumentClient, QueryCommand, GetCommand, PutCommand, TransactWriteCommand} from '@aws-sdk/lib-dynamodb';
import {S3Client, GetObjectCommand, PutObjectCommand, DeleteObjectCommand, HeadBucketCommand} from '@aws-sdk/client-s3';
import {SecretsManagerClient, GetSecretValueCommand} from '@aws-sdk/client-secrets-manager';
import {ApiError} from '../ai.mjs';
import {createHash} from 'node:crypto';
import {cities} from '../../src/data.js';

function publicCommunityZone(zone) {
  if (zone.coordinateExpiresAt < Date.now()) return {...zone, lat: cities.find(c => c.id === zone.city)?.center.lat, lng: cities.find(c => c.id === zone.city)?.center.lng, needsLocationRefresh: true};
  return zone;
}

export function createStorage(config, clients = {}) {
  const options = {region: config.region};
  const db = clients.db || DynamoDBDocumentClient.from(new DynamoDBClient(options));
  const s3 = clients.s3 || new S3Client(options);
  const secrets = clients.secrets || new SecretsManagerClient(options);
  const pending = config.pendingTable, reports = config.reportsTable, bucket = config.photoBucket;
  async function feed(kind) {
    let cursor, output = [];
    do {
      const result = await db.send(new QueryCommand({TableName: reports, IndexName: 'feed', KeyConditionExpression: '#kind = :kind', ExpressionAttributeNames: {'#kind': 'kind'}, ExpressionAttributeValues: {':kind': kind}, ScanIndexForward: false, ExclusiveStartKey: cursor}));
      output.push(...(result.Items || [])); cursor = result.LastEvaluatedKey;
    } while (cursor);
    return output;
  }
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
      return (await feed('report')).map(item => item.report);
    },
    async zones() { return (await feed('zone')).map(item => publicCommunityZone(item.zone)); },
    async registerZone(zone) {
      // Stable numeric IDs stay below national catalog IDs. A hash collision fails closed.
      const id = 2000000000 + Number.parseInt(createHash('sha256').update(zone.placeId).digest('hex').slice(0, 10), 16);
      const key = `zone:${id}`;
      const previous = (await db.send(new GetCommand({TableName: reports, Key: {id: key}, ConsistentRead: true}))).Item;
      if (previous && previous.placeId !== zone.placeId) throw new ApiError(409, 'No se pudo identificar la colonia. Intenta con otra ubicación.');
      const saved = previous ? {...previous.zone, lat: zone.lat, lng: zone.lng, coordinateExpiresAt: zone.coordinateExpiresAt} : {...zone, id};
      try {
        await db.send(new PutCommand({TableName: reports, Item: {id: key, kind: 'zone', placeId: zone.placeId, createdAt: previous?.createdAt || new Date().toISOString(), zone: saved}, ConditionExpression: 'attribute_not_exists(id) OR placeId = :place', ExpressionAttributeValues: {':place': zone.placeId}}));
      } catch (error) { if (error.name === 'ConditionalCheckFailedException') throw new ApiError(409, 'No se pudo identificar la colonia. Intenta con otra ubicación.'); throw error; }
      return publicCommunityZone(saved);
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
