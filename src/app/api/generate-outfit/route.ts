// API route for AI outfit generation using OpenRouter and Gemini 2.5 Flash Image
import { NextRequest, NextResponse } from 'next/server';
import { openrouter } from '@openrouter/ai-sdk-provider';
import { generateText } from 'ai';
import { 
  convertFileToBase64, 
  validateImageFile, 
  createOutfitPrompt, 
  handleApiError 
} from '@/lib/utils';
import { 
  GenerateOutfitResponse, 
  ApiError, 
  ApiResponse 
} from '@/types';

// Configuration
const MODEL_NAME = 'google/gemini-2.5-flash-image-preview';
const MAX_PROCESSING_TIME = 30000; // 30 seconds timeout

/**
 * POST /api/generate-outfit
 * Generates AI outfit visualization by compositing clothing onto person
 * 
 * Expects FormData with:
 * - personImage: File (image of person)
 * - clothingImage: File (image of clothing item)
 * 
 * Returns JSON response with generated outfit image or error details
 */
export async function POST(request: NextRequest): Promise<NextResponse<ApiResponse>> {
  const startTime = Date.now();
  
  try {
    // Validate environment configuration
    const apiKey = process.env.OPENROUTER_API_KEY;
    if (!apiKey) {
      const error: ApiError = {
        success: false,
        error: {
          message: 'OpenRouter API key not configured. Please set OPENROUTER_API_KEY in your environment variables.',
          code: 'MISSING_API_KEY',
          status: 500,
          details: 'Check your .env.local file and ensure OPENROUTER_API_KEY is set'
        }
      };
      return NextResponse.json(error, { status: 500 });
    }

    // Parse request data
    let formData: FormData;
    try {
      formData = await request.formData();
    } catch (parseError) {
      const error: ApiError = {
        success: false,
        error: {
          message: 'Invalid request format. Expected multipart/form-data.',
          code: 'INVALID_REQUEST_FORMAT',
          status: 400,
          details: 'Request must be sent as multipart/form-data with image files'
        }
      };
      return NextResponse.json(error, { status: 400 });
    }

    // Extract files from form data
    const personImageFile = formData.get('personImage') as File | null;
    const clothingImageFile = formData.get('clothingImage') as File | null;

    // Validate required files are present
    if (!personImageFile || !clothingImageFile) {
      const error: ApiError = {
        success: false,
        error: {
          message: 'Both personImage and clothingImage are required.',
          code: 'MISSING_REQUIRED_FILES',
          status: 400,
          details: 'Please upload both a person image and a clothing image'
        }
      };
      return NextResponse.json(error, { status: 400 });
    }

    // Validate person image
    const personValidation = validateImageFile(personImageFile);
    if (!personValidation.isValid) {
      const error: ApiError = {
        success: false,
        error: {
          message: `Invalid person image: ${personValidation.error}`,
          code: 'INVALID_PERSON_IMAGE',
          status: 400,
          details: getValidationErrorDetails(personValidation.error)
        }
      };
      return NextResponse.json(error, { status: 400 });
    }

    // Validate clothing image
    const clothingValidation = validateImageFile(clothingImageFile);
    if (!clothingValidation.isValid) {
      const error: ApiError = {
        success: false,
        error: {
          message: `Invalid clothing image: ${clothingValidation.error}`,
          code: 'INVALID_CLOTHING_IMAGE',
          status: 400,
          details: getValidationErrorDetails(clothingValidation.error)
        }
      };
      return NextResponse.json(error, { status: 400 });
    }

    // Convert images to base64 for AI model input
    let personImageBase64: string;
    let clothingImageBase64: string;

    try {
      [personImageBase64, clothingImageBase64] = await Promise.all([
        convertFileToBase64(personImageFile),
        convertFileToBase64(clothingImageFile)
      ]);
    } catch (conversionError) {
      const error: ApiError = {
        success: false,
        error: {
          message: 'Failed to process uploaded images.',
          code: 'IMAGE_PROCESSING_ERROR',
          status: 500,
          details: conversionError instanceof Error ? conversionError.message : 'Unknown image processing error'
        }
      };
      return NextResponse.json(error, { status: 500 });
    }

    // Create AI prompt for outfit generation
    const prompt = createOutfitPrompt(personImageBase64, clothingImageBase64);

    // Initialize OpenRouter provider
    const provider = openrouter(apiKey);

    // Prepare image content for AI model
    const imageContent = [
      {
        type: 'text' as const,
        text: prompt
      },
      {
        type: 'image' as const,
        image: `data:${personImageFile.type};base64,${personImageBase64}`
      },
      {
        type: 'image' as const,
        image: `data:${clothingImageFile.type};base64,${clothingImageBase64}`
      }
    ];

    // Generate AI outfit using Gemini 2.5 Flash Image
    let aiResponse;
    try {
      // Set timeout for AI generation
      const timeoutPromise = new Promise((_, reject) => {
        setTimeout(() => {
          reject(new Error('Request timeout - AI model took too long to respond'));
        }, MAX_PROCESSING_TIME);
      });

      const generatePromise = generateText({
        model: provider(MODEL_NAME, {
          responseModalities: ['TEXT', 'IMAGE']
        }),
        messages: [
          {
            role: 'user',
            content: imageContent
          }
        ],
        maxTokens: 4096,
        temperature: 0.7
      });

      aiResponse = await Promise.race([generatePromise, timeoutPromise]);

    } catch (aiError) {
      console.error('AI Generation Error:', aiError);
      const handledError = handleApiError(aiError);
      const error: ApiError = {
        success: false,
        error: {
          message: handledError.message,
          code: handledError.code,
          status: handledError.status,
          details: aiError instanceof Error ? aiError.message : 'AI model failed to generate outfit'
        }
      };
      return NextResponse.json(error, { status: handledError.status });
    }

    // Process AI response
    if (!aiResponse || !aiResponse.text) {
      const error: ApiError = {
        success: false,
        error: {
          message: 'AI model returned empty response.',
          code: 'EMPTY_AI_RESPONSE',
          status: 502,
          details: 'The AI model did not generate any content'
        }
      };
      return NextResponse.json(error, { status: 502 });
    }

    // Extract generated image from response
    // Note: The actual image extraction logic depends on the specific response format
    // from Gemini 2.5 Flash Image model. This is a placeholder implementation.
    let generatedImageData: string | undefined;
    let description = aiResponse.text;

    // Check if response contains image data (base64 or URL)
    // This will need to be adjusted based on actual OpenRouter/Gemini response format
    if (aiResponse.text.includes('data:image/')) {
      const imageMatch = aiResponse.text.match(/data:image\/[^;]+;base64,([A-Za-z0-9+/=]+)/);
      if (imageMatch) {
        generatedImageData = imageMatch[0]; // Full data URL
        description = aiResponse.text.replace(imageMatch[0], '').trim();
      }
    }

    // Calculate processing time
    const processingTime = Date.now() - startTime;

    // Build success response
    const response: GenerateOutfitResponse = {
      success: true,
      data: {
        generatedImageUrl: generatedImageData || '',
        generatedImageBase64: generatedImageData?.split(',')[1] || undefined,
        description: description || 'AI-generated outfit visualization',
        processingTime
      },
      message: 'Outfit generated successfully'
    };

    return NextResponse.json(response, { status: 200 });

  } catch (unexpectedError) {
    console.error('Unexpected API Error:', unexpectedError);
    const handledError = handleApiError(unexpectedError);
    const error: ApiError = {
      success: false,
      error: {
        message: handledError.message,
        code: handledError.code,
        status: handledError.status,
        details: unexpectedError instanceof Error ? unexpectedError.stack : 'Unexpected server error'
      }
    };
    return NextResponse.json(error, { status: handledError.status });
  }
}

/**
 * GET /api/generate-outfit
 * Returns API information and usage instructions
 */
export async function GET(): Promise<NextResponse> {
  const info = {
    endpoint: '/api/generate-outfit',
    method: 'POST',
    description: 'Generate AI outfit visualization by compositing clothing onto person images',
    contentType: 'multipart/form-data',
    parameters: {
      personImage: {
        type: 'File',
        required: true,
        description: 'Image of person to dress',
        supportedTypes: ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'],
        maxSize: '5MB'
      },
      clothingImage: {
        type: 'File', 
        required: true,
        description: 'Image of clothing item to apply',
        supportedTypes: ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'],
        maxSize: '5MB'
      }
    },
    response: {
      success: {
        success: true,
        data: {
          generatedImageUrl: 'string',
          generatedImageBase64: 'string (optional)',
          description: 'string (optional)',
          processingTime: 'number (ms)'
        },
        message: 'string'
      },
      error: {
        success: false,
        error: {
          message: 'string',
          code: 'string',
          status: 'number',
          details: 'string (optional)'
        }
      }
    },
    model: 'google/gemini-2.5-flash-image-preview',
    provider: 'OpenRouter'
  };

  return NextResponse.json(info, { status: 200 });
}

/**
 * Helper function to get detailed validation error messages
 */
function getValidationErrorDetails(error?: string): string {
  switch (error) {
    case 'invalid-file-type':
      return 'Only JPEG, PNG, and WebP image files are supported';
    case 'file-too-large':
      return 'File size must be less than 5MB';
    case 'no-file-selected':
      return 'Please select an image file';
    case 'upload-failed':
      return 'File upload failed, please try again';
    default:
      return 'Invalid file provided';
  }
}
