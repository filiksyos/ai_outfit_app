// Utility functions for AI outfit generation
import { SupportedImageTypes, FileValidationError } from '@/types';

// Maximum file size for image uploads (5MB)
const MAX_FILE_SIZE = 5 * 1024 * 1024;

// Supported MIME types for image uploads
const SUPPORTED_IMAGE_TYPES: SupportedImageTypes[] = [
  'image/jpeg',
  'image/jpg', 
  'image/png',
  'image/webp'
];

/**
 * Convert a File object to base64 string for AI model input
 * @param file - The File object to convert
 * @returns Promise resolving to base64 string without data URL prefix
 */
export const convertFileToBase64 = async (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        // Remove the data URL prefix (e.g., "data:image/jpeg;base64,")
        const base64 = reader.result.split(',')[1];
        resolve(base64);
      } else {
        reject(new Error('Failed to convert file to base64'));
      }
    };
    
    reader.onerror = () => {
      reject(new Error('File reading failed'));
    };
    
    reader.readAsDataURL(file);
  });
};

/**
 * Validate an uploaded image file
 * @param file - The File object to validate
 * @returns Object with validation result and error type if invalid
 */
export const validateImageFile = (file: File | null): {
  isValid: boolean;
  error?: FileValidationError;
} => {
  if (!file) {
    return {
      isValid: false,
      error: 'no-file-selected'
    };
  }

  // Check file type
  if (!SUPPORTED_IMAGE_TYPES.includes(file.type as SupportedImageTypes)) {
    return {
      isValid: false,
      error: 'invalid-file-type'
    };
  }

  // Check file size
  if (file.size > MAX_FILE_SIZE) {
    return {
      isValid: false,
      error: 'file-too-large'
    };
  }

  return {
    isValid: true
  };
};

/**
 * Create an appropriate prompt for the AI model to generate outfit visualization
 * @param personImageBase64 - Base64 encoded person image
 * @param clothingImageBase64 - Base64 encoded clothing item image
 * @returns Detailed prompt string for AI model
 */
export const createOutfitPrompt = (personImageBase64: string, clothingImageBase64: string): string => {
  return `You are an AI fashion stylist and image compositor. I need you to create a realistic visualization of how a clothing item would look when worn by a person.

TASK:
- I'm providing two images: one of a person and one of a clothing item
- Generate a realistic image showing the person wearing the clothing item
- The result should look natural and professionally styled

REQUIREMENTS:
1. Maintain the person's pose, body proportions, and facial features exactly
2. Fit the clothing item naturally on the person's body with proper sizing and draping
3. Ensure realistic lighting, shadows, and fabric behavior
4. Keep the background and overall composition intact
5. Make the clothing look like it naturally belongs on the person
6. Preserve image quality and details

STYLE GUIDELINES:
- Realistic photographic style (not cartoon or artistic interpretation)
- Natural fabric behavior and wrinkles
- Proper color matching and lighting consistency
- Professional fashion photography quality
- Maintain skin tone and lighting of the original person photo

Please generate a high-quality image showing this outfit combination with photorealistic results.`;
};

/**
 * Handle and standardize API errors for consistent response format
 * @param error - The error object from API calls or processing
 * @returns Standardized error object with message and status
 */
export const handleApiError = (error: unknown): {
  message: string;
  status: number;
  code: string;
} => {
  // OpenRouter API errors
  if (error instanceof Error) {
    const errorMessage = error.message.toLowerCase();
    
    if (errorMessage.includes('unauthorized') || errorMessage.includes('invalid api key')) {
      return {
        message: 'Invalid API key. Please check your OpenRouter API configuration.',
        status: 401,
        code: 'INVALID_API_KEY'
      };
    }
    
    if (errorMessage.includes('rate limit') || errorMessage.includes('too many requests')) {
      return {
        message: 'Rate limit exceeded. Please try again later.',
        status: 429,
        code: 'RATE_LIMIT_EXCEEDED'
      };
    }
    
    if (errorMessage.includes('insufficient credits') || errorMessage.includes('payment')) {
      return {
        message: 'Insufficient credits in OpenRouter account. Please add funds.',
        status: 402,
        code: 'INSUFFICIENT_CREDITS'
      };
    }
    
    if (errorMessage.includes('model') && errorMessage.includes('not available')) {
      return {
        message: 'The Gemini 2.5 Flash Image model is not available. Please try again later.',
        status: 503,
        code: 'MODEL_UNAVAILABLE'
      };
    }
    
    return {
      message: error.message || 'An unexpected error occurred while processing your request.',
      status: 500,
      code: 'PROCESSING_ERROR'
    };
  }
  
  return {
    message: 'An unknown error occurred. Please try again.',
    status: 500,
    code: 'UNKNOWN_ERROR'
  };
};

/**
 * Compress image file to optimize API calls (optional utility)
 * @param file - The File object to compress
 * @param maxWidth - Maximum width for the compressed image
 * @param quality - Compression quality (0-1)
 * @returns Promise resolving to compressed File object
 */
export const compressImage = async (
  file: File,
  maxWidth: number = 1024,
  quality: number = 0.8
): Promise<File> => {
  return new Promise((resolve, reject) => {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    const img = new Image();
    
    img.onload = () => {
      // Calculate new dimensions maintaining aspect ratio
      const ratio = Math.min(maxWidth / img.width, maxWidth / img.height);
      canvas.width = img.width * ratio;
      canvas.height = img.height * ratio;
      
      // Draw and compress
      ctx?.drawImage(img, 0, 0, canvas.width, canvas.height);
      
      canvas.toBlob(
        (blob) => {
          if (blob) {
            const compressedFile = new File([blob], file.name, {
              type: file.type,
              lastModified: Date.now()
            });
            resolve(compressedFile);
          } else {
            reject(new Error('Image compression failed'));
          }
        },
        file.type,
        quality
      );
    };
    
    img.onerror = () => {
      reject(new Error('Failed to load image for compression'));
    };
    
    img.src = URL.createObjectURL(file);
  });
};

/**
 * Format file size for display
 * @param bytes - File size in bytes
 * @returns Formatted string (e.g., "2.5 MB")
 */
export const formatFileSize = (bytes: number): string => {
  if (bytes === 0) return '0 Bytes';
  
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
};
