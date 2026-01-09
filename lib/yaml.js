/**
 * Модуль для генерации YAML-файлов
 */
import yaml from 'js-yaml';
import { extractTitle, extractHashtags, extractFirstLink } from './markdown.js';

/**
 * Генерирует содержимое YAML-файла на основе шаблона и данных сообщения
 * @param {Object} message - Сообщение из Telegram
 * @param {Date} date - Дата публикации
 * @param {string} templateContent - Содержимое шаблона YAML
 * @returns {string} - Содержимое YAML-файла
 */
export function generateYaml(message, date, templateContent) {
  // Извлекаем данные из сообщения
  const title = extractTitle(message.text);
  const hashtags = extractHashtags(message.text);
  const link = extractFirstLink(message.text);
  
  // Генерируем краткое описание
  const description = generateDescription(message.text);
  
  // Форматируем дату
  const formattedDate = formatDate(date);
  
  // Заполняем шаблон
  let yamlContent = templateContent
    .replace(/title: ['"]?TITLE['"]?/, `title: '${escapeYamlString(title)}'`)
    .replace(/alt: ['"]?ALT['"]?/, `alt: '${escapeYamlString(title)}'`)
    .replace(/description: ['"]?DESCRIPTION['"]?/, `description: '${escapeYamlString(description)}'`)
    .replace(/date: [^,\n]+/, `date: ${formattedDate}`);
  
  // Заменяем ссылку
  if (link) {
    yamlContent = yamlContent.replace(/link: URL/, `link: ${link}`);
  }
  
  // Заменяем теги
  if (hashtags.length > 0) {
    const tagsSection = hashtags.map(tag => `- ${tag}`).join('\n');
    yamlContent = yamlContent.replace(/tags:\n- TAG\n- TAG/, `tags:\n${tagsSection}`);
  }
  
  return yamlContent;
}

/**
 * Генерирует краткое описание на основе текста сообщения
 * @param {Array} textEntities - Текстовые сущности
 * @returns {string} - Краткое описание
 */
function generateDescription(textEntities) {
  if (!Array.isArray(textEntities)) {
    return '';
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
  
  // Удаляем хештеги и ссылки
  fullText = fullText
    .replace(/#\w+/g, '')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  
  // Ограничиваем длину описания
  const maxLength = 150;
  if (fullText.length > maxLength) {
    fullText = fullText.substring(0, maxLength).trim() + '...';
  }
  
  return fullText;
}

/**
 * Форматирует дату в формат YYYY-MM-DD
 * @param {Date} date - Дата
 * @returns {string} - Отформатированная дата
 */
function formatDate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  
  return `${year}-${month}-${day}`;
}

/**
 * Экранирует специальные символы в строке для YAML
 * @param {string} str - Исходная строка
 * @returns {string} - Экранированная строка
 */
function escapeYamlString(str) {
  return str
    .replace(/'/g, "''")
    .replace(/\n/g, ' ');
}
