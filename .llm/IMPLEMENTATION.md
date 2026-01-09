# Детальный план реализации скрипта обработки данных

## Обновление для Node.js 22 и ES модулей

Проект был обновлен для использования Node.js 22 и ES модулей (ESM) для улучшения производительности и современных возможностей JavaScript.

### Основные изменения:
- Добавлено `"type": "module"` в package.json
- Все `require()` заменены на `import`
- Все `module.exports` заменены на `export`
- Обновлены версии зависимостей для совместимости с Node.js 22
- Добавлены расширения `.js` к локальным импортам (требование ESM)

### Требования:
- Node.js >= 22.0.0
- Все зависимости обновлены до последних совместимых версий

## Структура проекта

```
/
├── result.json           # Исходные данные (большой файл)
├── example.json          # Пример структуры сообщения
├── template.yml          # Шаблон для YAML-файла
├── photos/               # Папка с оригинальными фотографиями
├── process.js            # Основной скрипт обработки
├── lib/                  # Вспомогательные модули
│   ├── markdown.js       # Конвертация в Markdown
│   ├── image.js          # Обработка изображений
│   ├── folder-name.js    # Генерация имен папок
│   └── yaml.js           # Генерация YAML
└── output/               # Выходная структура (будет создана скриптом)
    └── YYYY/             # Год публикации
        └── MM/           # Месяц публикации
            └── post-name/# Имя поста
                ├── index.yml
                ├── index.md
                ├── cover.avif
                └── original.jpg
```

## Основной скрипт (process.js)

```javascript
#!/usr/bin/env node

import fs from 'fs-extra';
import path from 'path';
import streamChain from 'stream-chain';
import streamJson from 'stream-json';
import streamJsonPick from 'stream-json/filters/Pick.js';
import streamJsonArray from 'stream-json/streamers/StreamArray.js';
import winston from 'winston';

// Деструктуризация для CommonJS модулей
const { chain } = streamChain;
const { parser } = streamJson;
const { pick } = streamJsonPick;
const { streamArray } = streamJsonArray;

// Импорт вспомогательных модулей
import { convertToMarkdown } from './lib/markdown.js';
import { processImage } from './lib/image.js';
import { generateFolderName } from './lib/folder-name.js';
import { generateYaml } from './lib/yaml.js';

// Настройка логирования
const logger = winston.createLogger({
  level: 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.printf(({ level, message, timestamp }) => {
      return `${timestamp} ${level}: ${message}`;
    })
  ),
  transports: [
    new winston.transports.Console(),
    new winston.transports.File({ filename: 'process.log' })
  ]
});

// Конфигурация
const config = {
  inputFile: 'result.json',
  outputDir: 'output',
  templateFile: 'template.yml',
  photosDir: 'photos'
};

// Счетчики для статистики
const stats = {
  processed: 0,
  errors: 0,
  skipped: 0
};

// Основная функция
async function processTelegramData() {
  logger.info('Starting processing Telegram data');
  
  // Загрузка шаблона YAML
  const templateContent = await fs.readFile(config.templateFile, 'utf8');
  
  // Создание выходной директории
  await fs.ensureDir(config.outputDir);
  
  // Настройка потоковой обработки JSON
  const pipeline = chain([
    fs.createReadStream(config.inputFile),
    parser(),
    pick({ filter: 'messages' }),
    streamArray()
  ]);

  // Обработка каждого сообщения
  pipeline.on('data', async (data) => {
    const message = data.value;
    
    // Пропускаем сообщения без текста или фото
    if (!message.text || !message.photo) {
      stats.skipped++;
      return;
    }
    
    try {
      await processMessage(message, templateContent);
      stats.processed++;
      
      // Логирование прогресса каждые 100 сообщений
      if (stats.processed % 100 === 0) {
        logger.info(`Processed ${stats.processed} messages`);
      }
    } catch (error) {
      stats.errors++;
      logger.error(`Error processing message ${message.id}: ${error.message}`);
    }
  });

  // Обработка завершения
  pipeline.on('end', () => {
    logger.info('Processing completed');
    logger.info(`Statistics: processed=${stats.processed}, errors=${stats.errors}, skipped=${stats.skipped}`);
  });
  
  // Обработка ошибок
  pipeline.on('error', (error) => {
    logger.error(`Pipeline error: ${error.message}`);
    process.exit(1);
  });
}

// Функция обработки отдельного сообщения
async function processMessage(message, templateContent) {
  // Извлечение даты
  const date = new Date(message.date);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  
  // Генерация имени папки
  const folderName = await generateFolderName(message);
  
  // Создание структуры папок
  const postPath = path.join(config.outputDir, String(year), month, folderName);
  await fs.ensureDir(postPath);
  
  // Обработка изображения
  if (message.photo) {
    await processImage(message.photo, config.photosDir, postPath);
  }
  
  // Генерация Markdown
  const markdown = convertToMarkdown(message.text);
  await fs.writeFile(path.join(postPath, 'index.md'), markdown);
  
  // Генерация YAML
  const yamlContent = generateYaml(message, date, templateContent);
  await fs.writeFile(path.join(postPath, 'index.yml'), yamlContent);
  
  logger.debug(`Processed message ${message.id} to ${postPath}`);
}

// Запуск скрипта
processTelegramData().catch(error => {
  logger.error(`Unhandled error: ${error.message}`);
  process.exit(1);
});
```

## Модуль конвертации в Markdown (lib/markdown.js)

```javascript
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
        // Если текст ссылки совпадает с URL, просто добавляем URL
        if (entity.text === entity.href) {
          markdown += entity.text;
        } else {
          markdown += `[${entity.text}](${entity.href})`;
        }
        break;
      case 'hashtag':
        // Хештеги оставляем как есть, они будут обработаны отдельно для YAML
        markdown += `#${entity.text.replace(/^#/, '')}`;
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

// Экспорты уже определены через export перед функциями
```

## Модуль обработки изображений (lib/image.js)

```javascript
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
 * @returns {Promise<void>}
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

// Экспорт уже определен через export перед функцией
```

## Модуль генерации имен папок (lib/folder-name.js)

```javascript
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

// Экспорт уже определен через export перед функцией
```

## Модуль генерации YAML (lib/yaml.js)

```javascript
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

// Экспорт уже определен через export перед функцией
```

## Файл package.json

```json
{
  "private": true,
  "name": "telegram-to-11ty",
  "version": "2.0.0",
  "description": "Конвертер данных из Telegram в формат для 11ty",
  "type": "module",
  "main": "process.js",
  "engines": {
    "node": ">=22.0.0"
  },
  "scripts": {
    "start": "node process.js",
    "test": "node test.js"
  },
  "dependencies": {
    "fs-extra": "^11.2.0",
    "js-yaml": "^4.1.0",
    "sharp": "^0.33.5",
    "slugify": "^1.6.6",
    "stream-chain": "^2.2.5",
    "stream-json": "^1.8.0",
    "winston": "^3.15.0"
  }
}
```

### Изменения в package.json:
- Добавлено `"type": "module"` для включения поддержки ES модулей
- Добавлено `"engines"` с требованием Node.js >= 22.0.0
- Обновлена версия до 2.0.0 (мажорное обновление из-за breaking changes)
- Обновлены все зависимости до последних версий:
  - fs-extra: 10.1.0 → 11.2.0
  - sharp: 0.30.7 → 0.33.5
  - slugify: 1.6.5 → 1.6.6
  - stream-json: 1.7.4 → 1.8.0
  - winston: 3.8.1 → 3.15.0
- Обновлен скрипт test для запуска test.js

## Инструкция по запуску

1. Установить зависимости:
   ```
   npm install
   ```

2. Запустить скрипт:
   ```
   npm start
   ```

3. Проверить результаты в папке `output/`

## Работа с CommonJS модулями в ESM

Некоторые пакеты (например, stream-chain, stream-json) являются CommonJS модулями и не поддерживают именованные экспорты в ES модулях. Для них используется следующий паттерн:

```javascript
// Импорт по умолчанию
import streamChain from 'stream-chain';
import streamJson from 'stream-json';
import streamJsonPick from 'stream-json/filters/Pick.js';
import streamJsonArray from 'stream-json/streamers/StreamArray.js';

// Деструктуризация после импорта
const { chain } = streamChain;
const { parser } = streamJson;
const { pick } = streamJsonPick;
const { streamArray } = streamJsonArray;
```

Это позволяет использовать CommonJS модули в ES модулях без ошибок типа "Named export not found".

## Преимущества использования ES модулей

1. **Производительность**: ES модули загружаются асинхронно и оптимизируются движком V8
2. **Tree-shaking**: Неиспользуемый код может быть удален при сборке
3. **Статический анализ**: Лучшая поддержка в IDE и инструментах статического анализа
4. **Современный стандарт**: ES модули - это официальный стандарт JavaScript
5. **Top-level await**: Возможность использовать await на верхнем уровне модуля

## Возможные улучшения

1. **Параллельная обработка**: Использовать worker_threads для параллельной обработки сообщений.

2. **Кэширование переводов**: Кэшировать результаты перевода для повторного использования.

3. **Интерактивный режим**: Добавить интерактивный режим для ручного подтверждения генерации имен папок.

4. **Прогресс-бар**: Добавить визуальный индикатор прогресса обработки.

5. **Тесты**: Добавить автоматические тесты для проверки корректности работы каждого модуля.

6. **Конфигурационный файл**: Вынести настройки в отдельный конфигурационный файл.

7. **Обработка ошибок**: Улучшить обработку ошибок и добавить возможность продолжения обработки с места остановки.