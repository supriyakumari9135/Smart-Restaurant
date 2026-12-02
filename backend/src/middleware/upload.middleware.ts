import { RequestHandler } from 'express';
import multer from 'multer';
import { HTTP_STATUS } from '../constants/httpStatus';
import {
  ALLOWED_MENU_IMAGE_MIMES,
  MAX_MENU_IMAGE_BYTES,
} from '../services/media.service';
import { AppError } from '../utils/AppError';

const uploader = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_MENU_IMAGE_BYTES,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    const normalized = file.mimetype.toLowerCase() === 'image/jpg'
      ? 'image/jpeg'
      : file.mimetype.toLowerCase();

    if (!(ALLOWED_MENU_IMAGE_MIMES as readonly string[]).includes(normalized)) {
      cb(
        new AppError(
          'Unsupported image MIME type. Allowed types: JPEG, PNG, WebP.',
          HTTP_STATUS.BAD_REQUEST,
          'UNSUPPORTED_IMAGE_TYPE'
        )
      );
      return;
    }

    cb(null, true);
  },
});

export const uploadSingleMenuImage: RequestHandler = (req, res, next) => {
  const middleware = uploader.single('image');
  middleware(req, res, (err: unknown) => {
    if (!err) {
      next();
      return;
    }

    if (err instanceof AppError) {
      next(err);
      return;
    }

    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        next(
          new AppError(
            'Image size exceeds the 5 MB upload limit',
            HTTP_STATUS.BAD_REQUEST,
            'IMAGE_TOO_LARGE'
          )
        );
        return;
      }

      next(new AppError(err.message, HTTP_STATUS.BAD_REQUEST, 'UPLOAD_ERROR'));
      return;
    }

    next(new AppError('Failed to process image upload', HTTP_STATUS.BAD_REQUEST, 'UPLOAD_ERROR'));
  });
};
