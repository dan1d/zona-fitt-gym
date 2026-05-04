import fs from 'node:fs';
import { google } from 'googleapis';
import type { OAuth2Client } from 'google-auth-library';
import type { GDriveClient } from './gdrive.service';

const FOLDER_MIME = 'application/vnd.google-apps.folder';
const DB_MIME = 'application/x-sqlite3';

export function createGDriveClient(auth: OAuth2Client): GDriveClient {
  const drive = google.drive({ version: 'v3', auth });

  return {
    async listFiles(nameQuery: string, parentId: string) {
      const qParts = [`'${parentId}' in parents`, 'trashed = false'];
      if (nameQuery) {
        qParts.push(`name = '${nameQuery}'`);
      }
      const res = await drive.files.list({
        q: qParts.join(' and '),
        fields: 'files(id, name)',
        spaces: 'drive',
      });
      return (res.data.files ?? []).map((f) => ({
        id: f.id!,
        name: f.name!,
      }));
    },

    async createFolder(name: string, parentId: string) {
      const res = await drive.files.create({
        requestBody: {
          name,
          mimeType: FOLDER_MIME,
          parents: [parentId],
        },
        fields: 'id',
      });
      return res.data.id!;
    },

    async uploadFile(localPath: string, name: string, parentId: string) {
      const res = await drive.files.create({
        requestBody: {
          name,
          parents: [parentId],
        },
        media: {
          mimeType: DB_MIME,
          body: fs.createReadStream(localPath),
        },
        fields: 'id',
      });
      return res.data.id!;
    },

    async deleteFile(fileId: string) {
      await drive.files.delete({ fileId });
    },
  };
}
