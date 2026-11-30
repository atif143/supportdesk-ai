import { NextFunction, Request, Response } from 'express';
import multer from 'multer';
import { v2 as cloudinary } from 'cloudinary';
import { env } from '../config';

// Pictures can be added to a new ticket and to a comment: up to 5, each up to 5 MB.
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
const MAX_IMAGES = 5;
const MAX_IMAGE_SIZE = 5 * 1024 * 1024; // 5 MB for each picture

// multer reads the files from the form and keeps them in memory (not on disk)
const imageReader = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_IMAGE_SIZE } });

// Middleware: reads the files called "images". If one is too big, or there are too many,
// it answers with a clear message.
export function readImages(req: Request, res: Response, next: NextFunction) {
  imageReader.array('images', MAX_IMAGES)(req, res, (error) => {
    if (error) {
      let message = 'Could not read the pictures';
      if (error.code === 'LIMIT_FILE_SIZE') message = 'Each picture must be 5 MB or smaller';
      if (error.code === 'LIMIT_UNEXPECTED_FILE') message = 'You can add up to 5 pictures';
      res.status(400).json({ error: message });
      return;
    }
    next();
  });
}

// Checks the pictures before we upload any of them.
// Returns the problem (status and message), or null if all is fine.
export function findImageProblem(images: Express.Multer.File[]) {
  for (const image of images) {
    if (!IMAGE_TYPES.includes(image.mimetype)) {
      return { status: 400, error: `${image.originalname} is not a JPG, PNG, GIF or WEBP picture` };
    }
  }
  // The Cloudinary library reads CLOUDINARY_URL from the environment by itself.
  // It looks like this: cloudinary://API_KEY:API_SECRET@CLOUD_NAME
  if (images.length > 0 && env.CLOUDINARY_URL === '') {
    return { status: 503, error: 'Picture upload is not set up on the server' };
  }
  return null;
}

// Sends one picture to Cloudinary and returns its web address (https://res.cloudinary.com/...)
function uploadImage(fileData: Buffer): Promise<string> {
  return new Promise((resolve, reject) => {
    const upload = cloudinary.uploader.upload_stream(
      { folder: 'supportdesk/uploads', resource_type: 'image' },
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

// Sends all the pictures to Cloudinary at the same time and returns their web addresses
export function uploadImages(images: Express.Multer.File[]) {
  return Promise.all(images.map((image) => uploadImage(image.buffer)));
}
