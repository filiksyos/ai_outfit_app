// Utility functions for AI outfit generation
import { 
  SupportedImageTypes, 
  FileValidationError, 
  UploadedImage, 
  ApiResponse, 
  GenerateOutfitResponse, 
  GeneratedResult,
  DownloadOptions,
  ErrorState
} from '@/types';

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

// API Integration Utilities

/**
 * Create FormData from UploadedImage objects for API calls
 * @param personImage - The uploaded person image
 * @param clothingImage - The uploaded clothing image
 * @returns FormData object ready for API submission
 */
export const createFormDataFromImages = (
  personImage: UploadedImage,
  clothingImage: UploadedImage
): FormData => {
  const formData = new FormData();
  formData.append('personImage', personImage.file);
  formData.append('clothingImage', clothingImage.file);
  return formData;
};

/**
 * Call the generate outfit API endpoint
 * @param personImage - The uploaded person image
 * @param clothingImage - The uploaded clothing image
 * @returns Promise resolving to API response
 */
export const callGenerateOutfitAPI = async (
  personImage: UploadedImage,
  clothingImage: UploadedImage
): Promise<ApiResponse> => {
  try {
    const formData = createFormDataFromImages(personImage, clothingImage);
    
    const response = await fetch('/api/generate-outfit', {
      method: 'POST',
      body: formData,
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => null);
      throw new Error(
        errorData?.error?.message || 
        `HTTP ${response.status}: ${response.statusText}`
      );
    }

    const data = await response.json();
    return validateApiResponse(data);
  } catch (error) {
    const errorDetails = handleApiError(error);
    return {
      success: false,
      error: {
        message: errorDetails.message,
        code: errorDetails.code,
        status: errorDetails.status,
        details: error instanceof Error ? error.message : 'Unknown error'
      }
    };
  }
};

/**
 * Validate API response structure and handle edge cases
 * @param response - Raw response from API
 * @returns Validated API response
 */
export const validateApiResponse = (response: any): ApiResponse => {
  if (!response || typeof response !== 'object') {
    return {
      success: false,
      error: {
        message: 'Invalid response format from API',
        code: 'INVALID_RESPONSE',
        status: 500
      }
    };
  }

  if (response.success === false) {
    return response as ApiResponse;
  }

  if (response.success === true && response.data) {
    // Validate required fields in success response
    const { data } = response;
    if (!data.generatedImageUrl && !data.generatedImageBase64) {
      return {
        success: false,
        error: {
          message: 'API response missing generated image data',
          code: 'MISSING_IMAGE_DATA',
          status: 500
        }
      };
    }

    return response as GenerateOutfitResponse;
  }

  return {
    success: false,
    error: {
      message: 'Unexpected API response format',
      code: 'INVALID_RESPONSE',
      status: 500
    }
  };
};

/**
 * Format processing time for user display
 * @param milliseconds - Processing time in milliseconds
 * @returns Formatted time string
 */
export const formatProcessingTime = (milliseconds: number): string => {
  if (milliseconds < 1000) {
    return `${milliseconds}ms`;
  }
  
  const seconds = Math.round(milliseconds / 1000);
  if (seconds < 60) {
    return `${seconds}s`;
  }
  
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;
  return `${minutes}m ${remainingSeconds}s`;
};

/**
 * Generate meaningful filename for downloaded images
 * @param prefix - Filename prefix (default: 'ai-outfit')
 * @param format - Image format
 * @returns Generated filename with timestamp
 */
export const generateFilename = (
  prefix: string = 'ai-outfit',
  format: 'png' | 'jpeg' = 'png'
): string => {
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-').split('T')[0];
  const timeString = new Date().toTimeString().split(' ')[0].replace(/:/g, '-');
  return `${prefix}-${timestamp}-${timeString}.${format}`;
};

/**
 * Download image from URL or base64 data
 * @param imageUrl - Image URL or data URL
 * @param options - Download options
 */
export const downloadImage = async (
  imageUrl: string,
  options: DownloadOptions
): Promise<void> => {
  try {
    let blob: Blob;
    
    if (imageUrl.startsWith('data:')) {
      // Handle base64 data URL
      const response = await fetch(imageUrl);
      blob = await response.blob();
    } else {
      // Handle regular URL
      const response = await fetch(imageUrl);
      if (!response.ok) {
        throw new Error(`Failed to fetch image: ${response.statusText}`);
      }
      blob = await response.blob();
    }

    // Convert to desired format if needed
    if (options.format === 'jpeg' && blob.type !== 'image/jpeg') {
      blob = await convertBlobToFormat(blob, 'image/jpeg', options.quality);
    } else if (options.format === 'png' && blob.type !== 'image/png') {
      blob = await convertBlobToFormat(blob, 'image/png');
    }

    // Create download link
    const downloadUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = downloadUrl;
    link.download = options.filename || generateFilename('ai-outfit', options.format);
    
    // Trigger download
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
    // Clean up
    URL.revokeObjectURL(downloadUrl);
  } catch (error) {
    handleDownloadError(error, options);
  }
};

/**
 * Convert blob to specified format
 * @param blob - Original blob
 * @param mimeType - Target MIME type
 * @param quality - Quality for JPEG (0-1)
 * @returns Converted blob
 */
const convertBlobToFormat = async (
  blob: Blob,
  mimeType: string,
  quality?: number
): Promise<Blob> => {
  return new Promise((resolve, reject) => {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    const img = new Image();

    img.onload = () => {
      canvas.width = img.width;
      canvas.height = img.height;
      ctx?.drawImage(img, 0, 0);
      
      canvas.toBlob(
        (convertedBlob) => {
          if (convertedBlob) {
            resolve(convertedBlob);
          } else {
            reject(new Error('Failed to convert image format'));
          }
        },
        mimeType,
        quality
      );
    };

    img.onerror = () => reject(new Error('Failed to load image for conversion'));
    img.src = URL.createObjectURL(blob);
  });
};

/**
 * Handle download failures gracefully
 * @param error - The error that occurred
 * @param options - Download options for context
 */
export const handleDownloadError = (error: unknown, options: DownloadOptions): void => {
  console.error('Download failed:', error);
  
  // You could show a toast notification or trigger a user-facing error here
  const errorMessage = error instanceof Error 
    ? error.message 
    : 'Failed to download image';
    
  // For now, we'll just alert the user
  // In a production app, you might want to use a more sophisticated notification system
  alert(`Download failed: ${errorMessage}`);
};

/**
 * Validate if a string is a valid image URL or data URL
 * @param url - URL to validate
 * @returns True if valid image URL
 */
export const isValidImageUrl = (url: string): boolean => {
  if (!url || typeof url !== 'string') {
    return false;
  }

  // Check for data URL
  if (url.startsWith('data:image/')) {
    return true;
  }

  // Check for HTTP/HTTPS URL
  try {
    const urlObj = new URL(url);
    return ['http:', 'https:'].includes(urlObj.protocol);
  } catch {
    return false;
  }
};

/**
 * Convert GenerateOutfitResponse to GeneratedResult for frontend use
 * @param response - API response
 * @param originalImages - Original uploaded images for metadata
 * @returns GeneratedResult object
 */
export const convertApiResponseToResult = (
  response: GenerateOutfitResponse,
  originalImages: {
    personImage: UploadedImage;
    clothingImage: UploadedImage;
  }
): GeneratedResult => {
  return {
    imageUrl: response.data.generatedImageUrl,
    imageBase64: response.data.generatedImageBase64,
    description: response.data.description,
    processingTime: response.data.processingTime,
    generatedAt: new Date(),
    metadata: {
      modelUsed: 'Gemini 2.5 Flash',
      promptVersion: '1.0',
      originalImages: {
        personImageName: originalImages.personImage.name,
        clothingImageName: originalImages.clothingImage.name
      }
    }
  };
};

/**
 * Convert API error response to ErrorState for frontend use
 * @param response - API error response
 * @returns ErrorState object
 */
export const convertApiErrorToErrorState = (response: any): ErrorState => {
  const isRetryable = !['INVALID_API_KEY', 'INSUFFICIENT_CREDITS'].includes(
    response.error?.code || ''
  );

  return {
    message: response.error?.message || 'An unknown error occurred',
    code: response.error?.code || 'UNKNOWN_ERROR',
    status: response.error?.status || 500,
    details: response.error?.details,
    isRetryable,
    timestamp: new Date()
  };
};
