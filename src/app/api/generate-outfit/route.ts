// API route for AI outfit generation using OpenRouter and Gemini 2.5 Flash Image
import { NextRequest, NextResponse } from 'next/server';
import { 
  convertFileToBase64, 
  validateImageFile, 
  handleApiError 
} from '@/lib/utils';
import { 
  GenerateOutfitResponse, 
  ApiError, 
  ApiResponse 
} from '@/types';
import { createClient } from '@/lib/supabase/server';
import { 
  uploadImage, 
  uploadDataUrl, 
  STORAGE_BUCKETS 
} from '@/lib/supabase/storage';

// Configuration
const MODEL_NAME = 'google/gemini-2.5-flash-image-preview';
const OPENROUTER_API_URL = 'https://openrouter.ai/api/v1/chat/completions';
const MAX_PROCESSING_TIME = 60000; // 60 seconds timeout

/**
 * Create the outfit generation prompt for the AI model
 */
function createOutfitPrompt(): string {
  return `You are an AI fashion stylist and image compositor. I'm providing two images: one of a person and one of a clothing item. Generate a realistic image showing the person wearing the clothing item.

TASK:
- Create a realistic visualization of how the clothing item would look when worn by the person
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
}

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
    console.log('🔍 Checking API key configuration...');
    const apiKey = process.env.OPENROUTER_API_KEY;
    if (!apiKey) {
      console.error('❌ No OpenRouter API key found in environment');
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
    console.log('✅ API key found, length:', apiKey.length);

    // Parse request data
    console.log('📋 Parsing FormData from request...');
    let formData: FormData;
    try {
      formData = await request.formData();
    } catch (parseError) {
      console.error('❌ Failed to parse FormData:', parseError);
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
    console.log('📁 Extracting files from FormData...');
    const personImageFile = formData.get('personImage') as File | null;
    const clothingImageFile = formData.get('clothingImage') as File | null;

    console.log('👤 Person image:', personImageFile ? `${personImageFile.name} (${personImageFile.size} bytes, ${personImageFile.type})` : 'null');
    console.log('👕 Clothing image:', clothingImageFile ? `${clothingImageFile.name} (${clothingImageFile.size} bytes, ${clothingImageFile.type})` : 'null');

    // Validate required files are present
    if (!personImageFile || !clothingImageFile) {
      console.error('❌ Missing required files');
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
    console.log('🔍 Validating person image...');
    const personValidation = validateImageFile(personImageFile);
    if (!personValidation.isValid) {
      console.error('❌ Person image validation failed:', personValidation.error);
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
    console.log('✅ Person image validated');

    // Validate clothing image
    console.log('🔍 Validating clothing image...');
    const clothingValidation = validateImageFile(clothingImageFile);
    if (!clothingValidation.isValid) {
      console.error('❌ Clothing image validation failed:', clothingValidation.error);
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
    console.log('✅ Clothing image validated');

    // Initialize Supabase client for storage operations
    console.log('🔧 Initializing Supabase client...');
    let supabase;
    let supabaseEnabled = false;
    
    try {
      supabase = await createClient();
      supabaseEnabled = true;
      console.log('✅ Supabase client initialized');
    } catch (supabaseError) {
      console.warn('⚠️ Supabase not configured, skipping storage:', supabaseError);
      // Continue without Supabase - images will only be processed in memory
    }

    // Upload images to Supabase Storage (if enabled)
    let personImageStorageUrl: string | undefined;
    let clothingImageStorageUrl: string | undefined;
    let personImageStoragePath: string | undefined;
    let clothingImageStoragePath: string | undefined;

    if (supabaseEnabled && supabase) {
      console.log('📤 Uploading images to Supabase Storage...');
      
      // Upload person image
      console.log('👤 Uploading person image...');
      const personUploadResult = await uploadImage(
        supabase,
        STORAGE_BUCKETS.PERSON_IMAGES,
        personImageFile
      );

      if (personUploadResult.success) {
        personImageStorageUrl = personUploadResult.publicUrl;
        personImageStoragePath = personUploadResult.path;
        console.log('✅ Person image uploaded:', personImageStorageUrl);
      } else {
        console.warn('⚠️ Failed to upload person image:', personUploadResult.error);
      }

      // Upload clothing image
      console.log('👕 Uploading clothing image...');
      const clothingUploadResult = await uploadImage(
        supabase,
        STORAGE_BUCKETS.CLOTHING_IMAGES,
        clothingImageFile
      );

      if (clothingUploadResult.success) {
        clothingImageStorageUrl = clothingUploadResult.publicUrl;
        clothingImageStoragePath = clothingUploadResult.path;
        console.log('✅ Clothing image uploaded:', clothingImageStorageUrl);
      } else {
        console.warn('⚠️ Failed to upload clothing image:', clothingUploadResult.error);
      }
    }

    // Convert images to base64 for AI model input
    console.log('🔄 Converting images to base64...');
    let personImageBase64: string;
    let clothingImageBase64: string;

    try {
      console.log('📸 Converting person image...');
      personImageBase64 = await convertFileToBase64(personImageFile);
      console.log('✅ Person image converted, length:', personImageBase64.length);
      
      console.log('👕 Converting clothing image...');
      clothingImageBase64 = await convertFileToBase64(clothingImageFile);
      console.log('✅ Clothing image converted, length:', clothingImageBase64.length);
    } catch (conversionError) {
      console.error('❌ Image conversion failed:', conversionError);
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

    console.log('🚀 Starting outfit generation with OpenRouter API...');

    // Prepare message content with both images
    const messageContent = [
      {
        type: 'text',
        text: createOutfitPrompt()
      },
      {
        type: 'image_url',
        image_url: {
          url: `data:${personImageFile.type};base64,${personImageBase64}`
        }
      },
      {
        type: 'image_url',
        image_url: {
          url: `data:${clothingImageFile.type};base64,${clothingImageBase64}`
        }
      }
    ];

    // Call OpenRouter API directly (like the working examples)
    console.log('🌐 Making request to OpenRouter API...');
    console.log('📡 URL:', OPENROUTER_API_URL);
    console.log('🤖 Model:', MODEL_NAME);
    console.log('📋 Message content items:', messageContent.length);
    
    let response: Response;
    try {
      response = await fetch(OPENROUTER_API_URL, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
          'HTTP-Referer': process.env.SITE_URL || 'http://localhost:3000',
          'X-Title': 'AI Outfit Generator',
        },
        body: JSON.stringify({
          model: MODEL_NAME,
          messages: [
            {
              role: 'user',
              content: messageContent
            }
          ],
          timeout: MAX_PROCESSING_TIME
        }),
      });
    } catch (fetchError) {
      console.error('❌ Fetch request failed:', fetchError);
      const handledError = handleApiError(fetchError);
      const error: ApiError = {
        success: false,
        error: {
          message: handledError.message,
          code: handledError.code,
          status: handledError.status,
          details: fetchError instanceof Error ? fetchError.message : 'Network request failed'
        }
      };
      return NextResponse.json(error, { status: handledError.status });
    }

    console.log('📊 Response status:', response.status, response.statusText);

    if (!response.ok) {
      const errorData = await response.text();
      console.error('❌ OpenRouter API error:', response.status, errorData);
      
      const handledError = handleApiError(new Error(`OpenRouter API error: ${response.status} ${response.statusText}`));
      const error: ApiError = {
        success: false,
        error: {
          message: handledError.message,
          code: handledError.code,
          status: handledError.status,
          details: errorData
        }
      };
      return NextResponse.json(error, { status: handledError.status });
    }

    const data = await response.json();
    console.log('✅ OpenRouter API Response:', JSON.stringify(data, null, 2));

    // Extract the response according to OpenRouter/Gemini format
    const choice = data.choices?.[0];
    const message = choice?.message;
    const finishReason = choice?.finish_reason;
    const generatedImages = message?.images || [];
    const generatedContent = message?.content;

    console.log('📝 Generated content:', generatedContent);
    console.log('🖼️ Generated images:', generatedImages);
    console.log('🏁 Finish reason:', finishReason);

    // Check if the response completed successfully
    if (!finishReason || !['stop', 'length', 'content_filter'].includes(finishReason)) {
      const error: ApiError = {
        success: false,
        error: {
          message: `AI generation incomplete. Reason: ${finishReason || 'unknown'}`,
          code: 'INCOMPLETE_GENERATION',
          status: 502,
          details: 'The AI model did not complete the generation process'
        }
      };
      return NextResponse.json(error, { status: 502 });
    }

    // Check if we got generated images
    if (generatedImages.length > 0) {
      console.log(`🖼️ Found ${generatedImages.length} generated image(s)`);
      
      // Get the first generated image
      const firstImage = generatedImages[0];
      let imageUrl = firstImage.image_url?.url;
      
      if (!imageUrl) {
        const error: ApiError = {
          success: false,
          error: {
            message: 'Generated image data is invalid or missing',
            code: 'INVALID_IMAGE_DATA',
            status: 502,
            details: 'The AI model generated an image but the data is not accessible'
          }
        };
        return NextResponse.json(error, { status: 502 });
      }

      // Calculate processing time
      const processingTime = Date.now() - startTime;

      // Extract base64 data if it's a data URL
      let base64Data: string | undefined;
      if (imageUrl.startsWith('data:image/')) {
        const base64Part = imageUrl.split(',')[1];
        if (base64Part) {
          base64Data = base64Part;
        }
      }

      // Upload generated image to Supabase Storage (if enabled)
      let generatedImageStorageUrl: string | undefined;
      let generatedImageStoragePath: string | undefined;

      if (supabaseEnabled && supabase && imageUrl.startsWith('data:image/')) {
        console.log('📤 Uploading generated image to Supabase Storage...');
        
        const generatedUploadResult = await uploadDataUrl(
          supabase,
          STORAGE_BUCKETS.GENERATED_OUTFITS,
          imageUrl,
          `generated-outfit-${Date.now()}.png`
        );

        if (generatedUploadResult.success) {
          generatedImageStorageUrl = generatedUploadResult.publicUrl;
          generatedImageStoragePath = generatedUploadResult.path;
          console.log('✅ Generated image uploaded:', generatedImageStorageUrl);
          
          // Use the Supabase URL as the primary image URL
          imageUrl = generatedImageStorageUrl;
        } else {
          console.warn('⚠️ Failed to upload generated image:', generatedUploadResult.error);
        }
      }

      // Build success response
      const successResponse: GenerateOutfitResponse = {
        success: true,
        data: {
          generatedImageUrl: imageUrl,
          generatedImageBase64: base64Data,
          description: generatedContent || 'AI-generated outfit visualization',
          processingTime,
          // Include storage URLs if available
          ...(personImageStorageUrl && { personImageUrl: personImageStorageUrl }),
          ...(clothingImageStorageUrl && { clothingImageUrl: clothingImageStorageUrl }),
          ...(personImageStoragePath && { personImagePath: personImageStoragePath }),
          ...(clothingImageStoragePath && { clothingImagePath: clothingImageStoragePath }),
          ...(generatedImageStoragePath && { generatedImagePath: generatedImageStoragePath }),
        },
        message: 'Outfit generated successfully'
      };

      console.log('✅ Returning successful response with generated image');
      console.log('📊 Storage URLs included:', {
        personImage: !!personImageStorageUrl,
        clothingImage: !!clothingImageStorageUrl,
        generatedImage: !!generatedImageStorageUrl,
      });
      return NextResponse.json(successResponse, { status: 200 });
    }

    // If no images but there's text content
    if (generatedContent) {
      console.log('📝 No images generated, only text content returned');
      const error: ApiError = {
        success: false,
        error: {
          message: 'AI model returned text instead of generating an image',
          code: 'NO_IMAGE_GENERATED',
          status: 502,
          details: `Model response: ${generatedContent.substring(0, 200)}...`
        }
      };
      return NextResponse.json(error, { status: 502 });
    }

    // No images and no content
    console.error('❌ No images or content generated');
    const error: ApiError = {
      success: false,
      error: {
        message: 'AI model did not generate any content',
        code: 'EMPTY_RESPONSE',
        status: 502,
        details: 'The AI model completed but returned no images or text'
      }
    };
    return NextResponse.json(error, { status: 502 });

  } catch (unexpectedError) {
    console.error('🚨 Unexpected API Error:', unexpectedError);
    console.error('🚨 Error stack:', unexpectedError instanceof Error ? unexpectedError.stack : 'No stack trace');
    
    const handledError = handleApiError(unexpectedError);
    const error: ApiError = {
      success: false,
      error: {
        message: handledError.message,
        code: handledError.code,
        status: handledError.status,
        details: unexpectedError instanceof Error ? unexpectedError.message : 'Unexpected server error'
      }
    };
    console.error('🚨 Returning error response:', JSON.stringify(error, null, 2));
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
