import { v2 as cloudinary } from 'cloudinary';
import { env } from '../config';

// The Cloudinary library reads CLOUDINARY_URL from the environment by itself.
// It looks like this: cloudinary://API_KEY:API_SECRET@CLOUD_NAME
export function canUploadImages() {
  return env.CLOUDINARY_URL !== '';
}

// Sends one image to Cloudinary and returns its web address (https://res.cloudinary.com/...)
export function uploadImage(fileData: Buffer): Promise<string> {
  return new Promise((resolve, reject) => {
    const upload = cloudinary.uploader.upload_stream(
      { folder: 'supportdesk/comments', resource_type: 'image' },
      (error, result) => {
        if (error || !result) {
          reject(error);
          return;
        }
        resolve(result.secure_url);
      },
    );
    upload.end(fileData);
  });
}
