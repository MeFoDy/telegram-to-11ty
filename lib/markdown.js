/**
 * Модуль для конвертации текста Telegram в Markdown
 */

/**
 * Преобразует текстовые сущности Telegram в Markdown
 * @param {Array} textEntities - Массив текстовых сущностей из Telegram
 * @returns {string} - Текст в формате Markdown
 */
export function convertToMarkdown(textEntities) {
  if (!Array.isArray(textEntities)) {
    return '';
  }
  
  let markdown = '';
  
  // Обработка каждой текстовой сущности
  for (const entity of textEntities) {
    if (typeof entity === 'string') {
      markdown += entity;
      continue;
    }
    
    switch (entity.type) {
      case 'bold':
        markdown += `**${entity.text}**`;
        break;
      case 'italic':
        markdown += `*${entity.text}*`;
        break;
      case 'code':
        markdown += `\`${entity.text}\``;
        break;
      case 'pre':
        markdown += `\`\`\`\n${entity.text}\n\`\`\``;
        break;
      case 'link':
        // Для ссылок просто добавляем URL как есть
        markdown += entity.text;
        break;
      case 'hashtag':
        // Хештеги оставляем как есть, они будут обработаны отдельно для YAML
        markdown += `#${entity.text.replace(/^#/, '')}`;
        break;
      case 'plain':
        // Обработка plain текста
        markdown += entity.text || '';
        break;
      default:
        markdown += entity.text || '';
    }
  }
  
  // Обработка переносов строк и форматирования
  markdown = markdown
    .replace(/\n{3,}/g, '\n\n') // Заменяем множественные переносы строк на двойной перенос
    .trim();
  
  return markdown;
}

/**
 * Извлекает хештеги из текстовых сущностей
 * @param {Array} textEntities - Массив текстовых сущностей из Telegram
 * @returns {Array} - Массив хештегов без символа #
 */
export function extractHashtags(textEntities) {
  if (!Array.isArray(textEntities)) {
    return [];
  }
  
  const hashtags = [];
  
  for (const entity of textEntities) {
    if (entity.type === 'hashtag') {
      hashtags.push(entity.text.replace(/^#/, ''));
    }
  }
  
  return hashtags;
}

/**
 * Извлекает первую ссылку из текстовых сущностей
 * @param {Array} textEntities - Массив текстовых сущностей из Telegram
 * @returns {string|null} - URL первой ссылки или null, если ссылок нет
 */
export function extractFirstLink(textEntities) {
  if (!Array.isArray(textEntities)) {
    return null;
  }
  
  for (const entity of textEntities) {
    if (entity.type === 'link') {
      return entity.text;
    }
  }
  
  return null;
}

/**
 * Извлекает заголовок из текстовых сущностей
 * @param {Array} textEntities - Массив текстовых сущностей из Telegram
 * @returns {string} - Заголовок поста
 */
export function extractTitle(textEntities) {
  if (!Array.isArray(textEntities)) {
    return '';
  }
  
  // Ищем первую сущность с типом 'bold', это обычно заголовок
  for (const entity of textEntities) {
    if (entity.type === 'bold') {
      return entity.text;
    }
  }
  
  // Если нет bold, берем первую строку текста
  let firstLine = '';
  for (const entity of textEntities) {
    if (typeof entity === 'string') {
      const lines = entity.split('\n');
      if (lines[0].trim()) {
        firstLine = lines[0].trim();
        break;
      }
    } else if (entity.text) {
      const lines = entity.text.split('\n');
      if (lines[0].trim()) {
        firstLine = lines[0].trim();
        break;
      }
    }
  }
  
  return firstLine;
}
