# Supabase Image Storage Setup Guide

This guide will help you set up Supabase for image storage in the AI Outfit Generator application.

## Overview

The application uses Supabase Storage to persist uploaded images and generated outfit visualizations. This provides:

- **Persistent Storage**: Images are stored permanently and can be accessed via public URLs
- **Scalability**: Supabase handles storage infrastructure and CDN delivery
- **Cost-Effective**: Free tier includes 1GB storage and 2GB bandwidth
- **Easy Integration**: Simple API for upload, download, and deletion

## Prerequisites

- A Supabase account (sign up at https://supabase.com/)
- Node.js and pnpm installed
- The AI Outfit Generator project set up locally

## Step 1: Create a Supabase Project

1. Go to https://supabase.com/ and sign in
2. Click "New Project"
3. Fill in the project details:
   - **Name**: AI Outfit Generator (or your preferred name)
   - **Database Password**: Choose a strong password (save this!)
   - **Region**: Choose the region closest to your users
   - **Pricing Plan**: Free tier is sufficient to start
4. Click "Create new project"
5. Wait for the project to be provisioned (takes ~2 minutes)

## Step 2: Get Your API Credentials

1. In your Supabase project dashboard, go to **Settings** > **API**
2. You'll need two values:
   - **Project URL**: Copy the URL under "Project URL"
   - **anon public key**: Copy the key under "Project API keys" > "anon public"

3. Add these to your `.env.local` file:

```bash
NEXT_PUBLIC_SUPABASE_URL=https://your-project-id.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key-here
```

## Step 3: Create Storage Buckets

The application requires three storage buckets for different types of images.

### Option A: Manual Setup (Recommended for beginners)

1. In your Supabase dashboard, go to **Storage**
2. Click "Create a new bucket"
3. Create the following buckets:

#### Bucket 1: person-images
- **Name**: `person-images`
- **Public bucket**: ✅ Yes
- **File size limit**: 10 MB
- **Allowed MIME types**: `image/jpeg`, `image/jpg`, `image/png`, `image/webp`

#### Bucket 2: clothing-images
- **Name**: `clothing-images`
- **Public bucket**: ✅ Yes
- **File size limit**: 10 MB
- **Allowed MIME types**: `image/jpeg`, `image/jpg`, `image/png`, `image/webp`

#### Bucket 3: generated-outfits
- **Name**: `generated-outfits`
- **Public bucket**: ✅ Yes
- **File size limit**: 10 MB
- **Allowed MIME types**: `image/jpeg`, `image/jpg`, `image/png`, `image/webp`

### Option B: Programmatic Setup (Advanced)

You can use the provided utility function to create buckets programmatically:

```typescript
import { createClient } from '@/lib/supabase/server';
import { createStorageBuckets } from '@/lib/supabase/storage';

// In an API route or server component
const supabase = await createClient();
await createStorageBuckets(supabase);
```

**Note**: This requires admin privileges and may not work with the anon key.

## Step 4: Configure Bucket Policies (Important!)

To ensure your buckets are publicly accessible, you need to set up the correct policies:

1. Go to **Storage** > Select a bucket > **Policies**
2. Click "New Policy"
3. Choose "For full customization" or use the template below

### Policy for Public Read Access

For each bucket, create a policy with these settings:

**Policy Name**: Public Access

**Allowed operation**: SELECT

**Policy definition**:
```sql
true
```

This allows anyone to read files from the bucket (necessary for displaying images).

### Policy for Authenticated Upload (Optional)

If you want to restrict uploads to authenticated users only:

**Policy Name**: Authenticated Upload

**Allowed operation**: INSERT

**Policy definition**:
```sql
auth.role() = 'authenticated'
```

For now, since the app doesn't have authentication, you can allow public uploads:

**Policy Name**: Public Upload

**Allowed operation**: INSERT

**Policy definition**:
```sql
true
```

**⚠️ Security Note**: In production, you should implement authentication and restrict uploads to authenticated users only.

## Step 5: Test Your Setup

1. Start your development server:
```bash
pnpm dev
```

2. Upload a person photo and clothing item
3. Generate an outfit
4. Check your Supabase Storage dashboard to see the uploaded images

## Step 6: Verify Storage URLs

After generating an outfit, check the browser console or API response. You should see:

```json
{
  "success": true,
  "data": {
    "generatedImageUrl": "https://your-project.supabase.co/storage/v1/object/public/generated-outfits/...",
    "personImageUrl": "https://your-project.supabase.co/storage/v1/object/public/person-images/...",
    "clothingImageUrl": "https://your-project.supabase.co/storage/v1/object/public/clothing-images/..."
  }
}
```

## Troubleshooting

### Issue: "Missing Supabase environment variables"

**Solution**: Make sure you've created a `.env.local` file with the correct credentials and restarted your dev server.

### Issue: "Failed to upload image to Supabase"

**Solutions**:
1. Verify your API credentials are correct
2. Check that the storage buckets exist and are named correctly
3. Ensure the buckets are set to "Public"
4. Verify the bucket policies allow public read/write access

### Issue: Images upload but can't be viewed

**Solution**: Make sure the buckets are set to "Public" and have the correct read policies.

### Issue: "Bucket not found" error

**Solution**: Double-check the bucket names match exactly:
- `person-images`
- `clothing-images`
- `generated-outfits`

## Optional: Database Table for Generation History

If you want to track generation history, create a table in Supabase:

1. Go to **SQL Editor** in your Supabase dashboard
2. Run this SQL:

```sql
-- Create generations table
CREATE TABLE generations (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  person_image_url TEXT NOT NULL,
  clothing_image_url TEXT NOT NULL,
  generated_image_url TEXT NOT NULL,
  person_image_path TEXT NOT NULL,
  clothing_image_path TEXT NOT NULL,
  generated_image_path TEXT NOT NULL,
  processing_time INTEGER NOT NULL,
  metadata JSONB
);

-- Create index for faster queries
CREATE INDEX idx_generations_created_at ON generations(created_at DESC);

-- Enable Row Level Security
ALTER TABLE generations ENABLE ROW LEVEL SECURITY;

-- Create policy for public read access
CREATE POLICY "Public read access" ON generations
  FOR SELECT USING (true);

-- Create policy for public insert (change this in production!)
CREATE POLICY "Public insert access" ON generations
  FOR INSERT WITH CHECK (true);
```

## Storage Limits

### Free Tier Limits:
- **Storage**: 1 GB
- **Bandwidth**: 2 GB per month
- **File uploads**: Unlimited

### Paid Tier (Pro):
- **Storage**: 100 GB included
- **Bandwidth**: 200 GB per month
- **Additional storage**: $0.021 per GB
- **Additional bandwidth**: $0.09 per GB

## Best Practices

1. **Image Optimization**: Compress images before upload to save storage space
2. **Cleanup**: Implement a cleanup job to delete old images periodically
3. **Authentication**: Add user authentication before deploying to production
4. **Monitoring**: Monitor your storage usage in the Supabase dashboard
5. **Backup**: Supabase automatically backs up your data, but consider additional backups for critical data

## Next Steps

- Implement user authentication with Supabase Auth
- Add a generation history feature to display past creations
- Set up automatic cleanup of old images
- Implement image optimization before upload
- Add analytics to track storage usage

## Resources

- [Supabase Storage Documentation](https://supabase.com/docs/guides/storage)
- [Supabase Storage API Reference](https://supabase.com/docs/reference/javascript/storage)
- [Supabase Pricing](https://supabase.com/pricing)

## Support

If you encounter issues:
1. Check the [Supabase Discord](https://discord.supabase.com/)
2. Review the [Supabase GitHub Discussions](https://github.com/supabase/supabase/discussions)
3. Check the application logs for detailed error messages
