/**
 * Модуль для обработки изображений
 */
import fs from 'fs-extra';
import path from 'path';
import sharp from 'sharp';

/**
 * Обрабатывает изображение: копирует оригинал и создает AVIF-версию
 * @param {string} photoPath - Путь к фотографии в исходных данных
 * @param {string} photosDir - Директория с оригинальными фотографиями
 * @param {string} outputDir - Директория для сохранения обработанных изображений
 * @returns {Promise<Object>} - Объект с путями к оригиналу и AVIF
 */
export async function processImage(photoPath, photosDir, outputDir) {
  // Проверяем, существует ли исходное изображение
  const originalPath = path.join(photosDir, path.basename(photoPath));
  
  if (!await fs.pathExists(originalPath)) {
    throw new Error(`Original image not found: ${originalPath}`);
  }
  
  // Копируем оригинальное изображение
  const originalOutputPath = path.join(outputDir, 'original' + path.extname(originalPath));
  await fs.copy(originalPath, originalOutputPath);
  
  // Создаем AVIF-версию
  const avifOutputPath = path.join(outputDir, 'cover.avif');
  
  await sharp(originalPath)
    .avif({
      quality: 80, // Хорошее качество с разумным сжатием
      lossless: false
    })
    .toFile(avifOutputPath);
  
  return {
    original: originalOutputPath,
    avif: avifOutputPath
  };
}
