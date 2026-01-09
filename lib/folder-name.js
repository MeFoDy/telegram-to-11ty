/**
 * Модуль для генерации имен папок на основе содержимого поста
 */
import slugify from 'slugify';
import { extractTitle } from './markdown.js';

/**
 * Генерирует имя папки на основе содержимого сообщения
 * @param {Object} message - Сообщение из Telegram
 * @returns {Promise<string>} - Имя папки
 */
export async function generateFolderName(message) {
  // Извлекаем заголовок
  const title = extractTitle(message.text);
  
  // Определяем ключевые слова из текста
  const keywords = extractKeywords(message.text);
  
  // Генерируем имя на английском
  const englishName = await translateToEnglish(title || keywords.join(' '));
  
  // Создаем slug (URL-friendly имя)
  const slug = slugify(englishName, {
    lower: true,
    strict: true,
    replacement: '-'
  });
  
  // Если slug пустой или слишком короткий, используем ID сообщения
  if (!slug || slug.length < 3) {
    return `post-${message.id}`;
  }
  
  // Ограничиваем длину slug
  const maxLength = 50;
  const truncatedSlug = slug.length > maxLength ? slug.substring(0, maxLength) : slug;
  
  return truncatedSlug;
}

/**
 * Извлекает ключевые слова из текста сообщения
 * @param {Array} textEntities - Текстовые сущности
 * @returns {Array} - Массив ключевых слов
 */
function extractKeywords(textEntities) {
  if (!Array.isArray(textEntities)) {
    return [];
  }
  
  // Объединяем весь текст
  let fullText = '';
  for (const entity of textEntities) {
    if (typeof entity === 'string') {
      fullText += entity;
    } else if (entity.text) {
      fullText += entity.text;
    }
  }
  
  // Удаляем специальные символы и разбиваем на слова
  const words = fullText
    .replace(/[^\p{L}\p{N}\s]/gu, '')
    .split(/\s+/)
    .filter(word => word.length > 3)
    .slice(0, 5);
  
  return words;
}

/**
 * Переводит текст на английский язык
 * Примечание: в реальном приложении здесь можно использовать API перевода
 * или более сложную логику для генерации английских названий
 * @param {string} text - Исходный текст
 * @returns {Promise<string>} - Текст на английском
 */
async function translateToEnglish(text) {
  // Здесь должна быть реализация перевода
  // Для примера используем простую транслитерацию
  
  // Простая карта транслитерации для кириллицы
  const cyrillicMap = {
    'а': 'a', 'б': 'b', 'в': 'v', 'г': 'g', 'д': 'd', 'е': 'e', 'ё': 'yo',
    'ж': 'zh', 'з': 'z', 'и': 'i', 'й': 'y', 'к': 'k', 'л': 'l', 'м': 'm',
    'н': 'n', 'о': 'o', 'п': 'p', 'р': 'r', 'с': 's', 'т': 't', 'у': 'u',
    'ф': 'f', 'х': 'h', 'ц': 'ts', 'ч': 'ch', 'ш': 'sh', 'щ': 'sch', 'ъ': '',
    'ы': 'y', 'ь': '', 'э': 'e', 'ю': 'yu', 'я': 'ya',
    'А': 'A', 'Б': 'B', 'В': 'V', 'Г': 'G', 'Д': 'D', 'Е': 'E', 'Ё': 'Yo',
    'Ж': 'Zh', 'З': 'Z', 'И': 'I', 'Й': 'Y', 'К': 'K', 'Л': 'L', 'М': 'M',
    'Н': 'N', 'О': 'O', 'П': 'P', 'Р': 'R', 'С': 'S', 'Т': 'T', 'У': 'U',
    'Ф': 'F', 'Х': 'H', 'Ц': 'Ts', 'Ч': 'Ch', 'Ш': 'Sh', 'Щ': 'Sch', 'Ъ': '',
    'Ы': 'Y', 'Ь': '', 'Э': 'E', 'Ю': 'Yu', 'Я': 'Ya'
  };
  
  // Транслитерация
  let result = '';
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    result += cyrillicMap[char] || char;
  }
  
  // В реальном приложении здесь должен быть вызов API перевода
  // или более сложная логика генерации английских названий
  
  return result;
}
