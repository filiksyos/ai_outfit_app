// Supabase Storage utility functions for image management
import { SupabaseClient } from '@supabase/supabase-js';
import { Database } from '@/types/supabase';

// Storage bucket names
export const STORAGE_BUCKETS = {
  PERSON_IMAGES: 'person-images',
  CLOTHING_IMAGES: 'clothing-images',
  GENERATED_OUTFITS: 'generated-outfits',
} as const;

export type StorageBucket = typeof STORAGE_BUCKETS[keyof typeof STORAGE_BUCKETS];

/**
 * Upload result interface
 */
export interface UploadResult {
  success: boolean;
  path?: string;
  publicUrl?: string;
  error?: string;
}

/**
 * Upload an image file to Supabase Storage
 * 
 * @param supabase - Supabase client instance
 * @param bucket - Storage bucket name
 * @param file - File to upload
 * @param path - Optional custom path (defaults to generated UUID)
 * @returns Upload result with public URL
 */
export async function uploadImage(
  supabase: SupabaseClient<Database>,
  bucket: StorageBucket,
  file: File,
  path?: string
): Promise<UploadResult> {
  try {
    // Generate a unique filename if path not provided
    const fileName = path || `${Date.now()}-${crypto.randomUUID()}-${file.name}`;
    
    // Upload the file
    const { data, error } = await supabase.storage
      .from(bucket)
      .upload(fileName, file, {
        cacheControl: '3600',
        upsert: false,
      });

    if (error) {
      console.error(`Upload error to ${bucket}:`, error);
      return {
        success: false,
        error: error.message,
      };
    }

    // Get the public URL
    const { data: urlData } = supabase.storage
      .from(bucket)
      .getPublicUrl(data.path);

    return {
      success: true,
      path: data.path,
      publicUrl: urlData.publicUrl,
    };
  } catch (error) {
    console.error('Unexpected upload error:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown upload error',
    };
  }
}

/**
 * Upload a base64 encoded image to Supabase Storage
 * 
 * @param supabase - Supabase client instance
 * @param bucket - Storage bucket name
 * @param base64Data - Base64 encoded image data (without data URL prefix)
 * @param fileName - File name for the uploaded image
 * @param mimeType - MIME type of the image
 * @returns Upload result with public URL
 */
export async function uploadBase64Image(
  supabase: SupabaseClient<Database>,
  bucket: StorageBucket,
  base64Data: string,
  fileName: string,
  mimeType: string = 'image/png'
): Promise<UploadResult> {
  try {
    // Convert base64 to buffer
    const buffer = Buffer.from(base64Data, 'base64');
    
    // Generate a unique filename
    const uniqueFileName = `${Date.now()}-${crypto.randomUUID()}-${fileName}`;
    
    // Upload the buffer
    const { data, error } = await supabase.storage
      .from(bucket)
      .upload(uniqueFileName, buffer, {
        cacheControl: '3600',
        upsert: false,
        contentType: mimeType,
      });

    if (error) {
      console.error(`Upload error to ${bucket}:`, error);
      return {
        success: false,
        error: error.message,
      };
    }

    // Get the public URL
    const { data: urlData } = supabase.storage
      .from(bucket)
      .getPublicUrl(data.path);

    return {
      success: true,
      path: data.path,
      publicUrl: urlData.publicUrl,
    };
  } catch (error) {
    console.error('Unexpected upload error:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown upload error',
    };
  }
}

/**
 * Upload a data URL (base64 with prefix) to Supabase Storage
 * 
 * @param supabase - Supabase client instance
 * @param bucket - Storage bucket name
 * @param dataUrl - Data URL (e.g., "data:image/png;base64,...")
 * @param fileName - File name for the uploaded image
 * @returns Upload result with public URL
 */
export async function uploadDataUrl(
  supabase: SupabaseClient<Database>,
  bucket: StorageBucket,
  dataUrl: string,
  fileName: string
): Promise<UploadResult> {
  try {
    // Extract MIME type and base64 data from data URL
    const matches = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
    
    if (!matches || matches.length !== 3) {
      return {
        success: false,
        error: 'Invalid data URL format',
      };
    }

    const mimeType = matches[1];
    const base64Data = matches[2];

    return await uploadBase64Image(supabase, bucket, base64Data, fileName, mimeType);
  } catch (error) {
    console.error('Unexpected upload error:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown upload error',
    };
  }
}

/**
 * Delete an image from Supabase Storage
 * 
 * @param supabase - Supabase client instance
 * @param bucket - Storage bucket name
 * @param path - Path to the file in storage
 * @returns Success status
 */
export async function deleteImage(
  supabase: SupabaseClient<Database>,
  bucket: StorageBucket,
  path: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const { error } = await supabase.storage
      .from(bucket)
      .remove([path]);

    if (error) {
      console.error(`Delete error from ${bucket}:`, error);
      return {
        success: false,
        error: error.message,
      };
    }

    return { success: true };
  } catch (error) {
    console.error('Unexpected delete error:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown delete error',
    };
  }
}

/**
 * Get the public URL for a stored image
 * 
 * @param supabase - Supabase client instance
 * @param bucket - Storage bucket name
 * @param path - Path to the file in storage
 * @returns Public URL
 */
export function getPublicUrl(
  supabase: SupabaseClient<Database>,
  bucket: StorageBucket,
  path: string
): string {
  const { data } = supabase.storage
    .from(bucket)
    .getPublicUrl(path);

  return data.publicUrl;
}

/**
 * List all files in a storage bucket
 * 
 * @param supabase - Supabase client instance
 * @param bucket - Storage bucket name
 * @param path - Optional path prefix to filter files
 * @returns List of files
 */
export async function listFiles(
  supabase: SupabaseClient<Database>,
  bucket: StorageBucket,
  path: string = ''
) {
  try {
    const { data, error } = await supabase.storage
      .from(bucket)
      .list(path, {
        limit: 100,
        offset: 0,
        sortBy: { column: 'created_at', order: 'desc' },
      });

    if (error) {
      console.error(`List error from ${bucket}:`, error);
      return {
        success: false,
        error: error.message,
        files: [],
      };
    }

    return {
      success: true,
      files: data,
    };
  } catch (error) {
    console.error('Unexpected list error:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown list error',
      files: [],
    };
  }
}

/**
 * Create storage buckets if they don't exist
 * This is a utility function for initial setup
 * 
 * @param supabase - Supabase client instance (must have admin privileges)
 */
export async function createStorageBuckets(
  supabase: SupabaseClient<Database>
): Promise<void> {
  const buckets = Object.values(STORAGE_BUCKETS);

  for (const bucket of buckets) {
    try {
      // Check if bucket exists
      const { data: existingBuckets } = await supabase.storage.listBuckets();
      const bucketExists = existingBuckets?.some((b) => b.name === bucket);

      if (!bucketExists) {
        // Create bucket with public access
        const { error } = await supabase.storage.createBucket(bucket, {
          public: true,
          fileSizeLimit: 10485760, // 10MB
          allowedMimeTypes: ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'],
        });

        if (error) {
          console.error(`Failed to create bucket ${bucket}:`, error);
        } else {
          console.log(`✅ Created storage bucket: ${bucket}`);
        }
      } else {
        console.log(`✅ Storage bucket already exists: ${bucket}`);
      }
    } catch (error) {
      console.error(`Error checking/creating bucket ${bucket}:`, error);
    }
  }
}
