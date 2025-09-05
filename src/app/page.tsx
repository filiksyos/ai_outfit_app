'use client';

import { useState } from 'react';
import { ImageUpload } from '@/components';
import { UploadedImage } from '@/types';

export default function Home() {
  const [personPhoto, setPersonPhoto] = useState<UploadedImage | null>(null);
  const [clothingItem, setClothingItem] = useState<UploadedImage | null>(null);

  const handlePersonPhotoSelect = (image: UploadedImage | null) => {
    setPersonPhoto(image);
  };

  const handleClothingItemSelect = (image: UploadedImage | null) => {
    setClothingItem(image);
  };

  return (
    <div className="font-sans min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 dark:from-gray-900 dark:to-gray-800">
      <div className="container mx-auto px-4 py-12">
        <div className="max-w-4xl mx-auto text-center">
          <h1 className="text-4xl md:text-6xl font-bold text-gray-900 dark:text-white mb-6">
            AI Outfit Generator
          </h1>
          <p className="text-lg text-gray-600 dark:text-gray-300 mb-12">
            Generate realistic images of people wearing different clothing items using AI.
            Upload a photo of a person and a clothing item to see how they look together.
          </p>
          
          <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl p-8 md:p-12">
            <div className="grid md:grid-cols-2 gap-8">
              {/* Person Photo Upload */}
              <ImageUpload
                label="Person Photo"
                onImageSelect={handlePersonPhotoSelect}
                className="space-y-4"
              />

              {/* Clothing Item Upload */}
              <ImageUpload
                label="Clothing Item"
                onImageSelect={handleClothingItemSelect}
                className="space-y-4"
              />
            </div>
            
            <div className="mt-8">
              <button
                type="button"
                className="w-full bg-gradient-to-r from-blue-600 to-indigo-600 text-white font-semibold py-4 px-8 rounded-xl hover:from-blue-700 hover:to-indigo-700 transition-all duration-200 shadow-lg hover:shadow-xl disabled:opacity-50 disabled:cursor-not-allowed"
                disabled={!personPhoto || !clothingItem}
              >
                Generate AI Outfit
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
