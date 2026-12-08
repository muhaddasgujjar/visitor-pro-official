/**
 * Private object storage for ID images and photos (contract section 9). Phones never get bucket
 * credentials: they get a URL signed for one object and one method that expires after 60 seconds.
 * Objects are stored under <org_id>/<key>, so a key from one organization never reaches another's file.
 */
import {
  CreateBucketCommand, DeleteObjectCommand, GetObjectCommand, HeadBucketCommand, HeadObjectCommand, ListObjectsV2Command, PutObjectCommand, S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Inject, Injectable, type OnModuleDestroy } from '@nestjs/common';

import { ENV, type Env } from '../config/env';

/** Contract: signed URLs expire after 60 seconds. */
export const SIGNED_URL_SECONDS = 60;

@Injectable()
export class StorageService implements OnModuleDestroy {
  private readonly bucket: string;
  /** For calls the API makes itself. */
  private readonly internal: S3Client;
  /** Signs URLs for the host phones reach (no request is sent through it). */
  private readonly publicSigner: S3Client;
  private bucketReady: Promise<void> | null = null;

  constructor(@Inject(ENV) env: Env) {
    const client = (endpoint: string) =>
      new S3Client({
        endpoint,
        region: env.S3_REGION,
        forcePathStyle: true,
        credentials: { accessKeyId: env.S3_ACCESS_KEY, secretAccessKey: env.S3_SECRET_KEY },
        // Presigned URLs carry no checksum the phone would have to compute.
        requestChecksumCalculation: 'WHEN_REQUIRED',
        responseChecksumValidation: 'WHEN_REQUIRED',
      });
    this.bucket = env.S3_BUCKET;
    this.internal = client(env.S3_ENDPOINT);
    this.publicSigner = client(env.S3_PUBLIC_ENDPOINT ?? env.S3_ENDPOINT);
  }

  onModuleDestroy() {
    this.internal.destroy();
    this.publicSigner.destroy();
  }

  private objectKey(orgId: string, key: string) {
    return `${orgId}/${key}`;
  }

  /** Makes the bucket on first use in development and tests; production buckets already exist. */
  private ensureBucket(): Promise<void> {
    this.bucketReady ??= (async () => {
      try {
        await this.internal.send(new HeadBucketCommand({ Bucket: this.bucket }));
      } catch {
        await this.internal.send(new CreateBucketCommand({ Bucket: this.bucket })).catch((e: { name?: string }) => {
          if (e?.name !== 'BucketAlreadyOwnedByYou' && e?.name !== 'BucketAlreadyExists') throw e;
        });
      }
    })().catch((e) => {
      this.bucketReady = null;
      throw e;
    });
    return this.bucketReady;
  }

  /** A URL the phone PUTs the file to, with exactly this Content-Type. */
  async signPut(orgId: string, key: string, contentType: string): Promise<string> {
    await this.ensureBucket();
    return getSignedUrl(this.publicSigner, new PutObjectCommand({ Bucket: this.bucket, Key: this.objectKey(orgId, key), ContentType: contentType }), {
      expiresIn: SIGNED_URL_SECONDS,
    });
  }

  /** A URL the phone GETs the file from. */
  async signGet(orgId: string, key: string): Promise<string> {
    await this.ensureBucket();
    return getSignedUrl(this.publicSigner, new GetObjectCommand({ Bucket: this.bucket, Key: this.objectKey(orgId, key) }), { expiresIn: SIGNED_URL_SECONDS });
  }

  /** Stores a file the API made itself (a report PDF); the phone then gets it by signGet. */
  async put(orgId: string, key: string, body: Uint8Array, contentType: string): Promise<void> {
    await this.ensureBucket();
    await this.internal.send(new PutObjectCommand({ Bucket: this.bucket, Key: this.objectKey(orgId, key), Body: body, ContentType: contentType }));
  }

  /** Whether the phone finished the upload (a visit only points at files that are there). */
  async exists(orgId: string, key: string): Promise<boolean> {
    await this.ensureBucket();
    try {
      await this.internal.send(new HeadObjectCommand({ Bucket: this.bucket, Key: this.objectKey(orgId, key) }));
      return true;
    } catch (e) {
      const status = (e as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode;
      if (status === 404 || (e as { name?: string }).name === 'NotFound') return false;
      throw e;
    }
  }

  /** Deletes a file (ID image retention, old report PDFs). Deleting a missing file is not an error. */
  async remove(orgId: string, key: string): Promise<void> {
    await this.ensureBucket();
    await this.internal.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: this.objectKey(orgId, key) }));
  }

  /** Keys under a folder of the organization last changed before `before` (at most 1000 a call). */
  async listOlder(orgId: string, folder: string, before: Date): Promise<string[]> {
    await this.ensureBucket();
    const prefix = this.objectKey(orgId, `${folder}/`);
    const res = await this.internal.send(new ListObjectsV2Command({ Bucket: this.bucket, Prefix: prefix, MaxKeys: 1000 }));
    return (res.Contents ?? [])
      .filter((o) => o.Key && o.LastModified && o.LastModified < before)
      .map((o) => o.Key!.slice(orgId.length + 1));
  }
}
