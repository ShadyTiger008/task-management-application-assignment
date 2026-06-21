// 1. Injectable makes this service reusable, InternalServerErrorException is a warning when something breaks in the kitchen.
import { Injectable, InternalServerErrorException } from '@nestjs/common';
// 2. ConfigService lets us read our Cloudinary password and keys from the settings.
import { ConfigService } from '@nestjs/config';
// 3. We import the Cloudinary library to talk to the cloud service, naming the tool "cloudinary".
import {
  UploadApiResponse,
  UploadApiErrorResponse,
  v2 as cloudinary,
} from 'cloudinary';
// 4. Readable lets us turn static files into a flowing stream of data (like pouring water through a pipe).
import { Readable } from 'stream';

@Injectable()
export class CloudinaryService {
  // 5. In the constructor, we fetch our Cloudinary security keys from the environment config and configure Cloudinary.
  constructor(private configService: ConfigService) {
    cloudinary.config({
      cloud_name:
        this.configService.get<string>('CLOUDINARY_CLOUD_NAME') || 'ddcpocb6l',
      api_key: this.configService.get<string>('CLOUDINARY_API_KEY'),
      api_secret: this.configService.get<string>('CLOUDINARY_API_SECRET'),
    });
  }

  // 6. uploadFile uploads a file (like an image or PDF) to a Cloudinary folder. It returns a Promise because uploading takes time.
  async uploadFile(
    file: Express.Multer.File,
    folder = 'task_manager',
  ): Promise<UploadApiResponse> {
    return new Promise((resolve, reject) => {
      // 7. We create an upload stream that sends files up to Cloudinary. We set the folder and autodetect the file type (image, video, doc, etc.).
      const uploadStream = cloudinary.uploader.upload_stream(
        { folder, resource_type: 'auto' },
        // 8. This is a callback function. It runs when Cloudinary finishes uploading.
        (
          error: UploadApiErrorResponse | undefined,
          result: UploadApiResponse | undefined,
        ) => {
          if (error) {
            // 9. If there's an error, we reject the promise and tell the kitchen something went wrong.
            return reject(
              new InternalServerErrorException(
                error.message || 'Cloudinary upload failed',
              ),
            );
          }
          if (!result) {
            // 10. If there's no result, we reject the promise.
            return reject(
              new InternalServerErrorException(
                'Cloudinary returned an empty response',
              ),
            );
          }
          // 11. If it succeeded, we resolve the promise with the upload results (like the image URL).
          resolve(result);
        },
      );

      // 12. Since the file is stored in memory as a static Buffer, we convert it into a stream of data.
      const readableStream = new Readable();
      readableStream.push(file.buffer); // 13. Push the file bytes.
      readableStream.push(null); // 14. Push 'null' to say: "That's the end of the file!"
      readableStream.pipe(uploadStream); // 15. Pipe (pour) the file stream directly into the Cloudinary upload stream.
    });
  }

  // 16. deleteFile deletes an uploaded file from Cloudinary using its unique ID (publicId).
  async deleteFile(publicId: string): Promise<any> {
    return new Promise((resolve, reject) => {
      // 17. We call the Cloudinary library's destroy function to delete the file.
      cloudinary.uploader.destroy(publicId, (error, result) => {
        if (error) return reject(error); // 18. Reject on error.
        resolve(result); // 19. Resolve with result on success.
      });
    });
  }
}
