#!/usr/bin/env node

import fs from 'fs-extra';
import path from 'path';
import streamChain from 'stream-chain';
import streamJson from 'stream-json';
import streamJsonPick from 'stream-json/filters/Pick.js';
import streamJsonArray from 'stream-json/streamers/StreamArray.js';
import winston from 'winston';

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
  level: 'debug',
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
  inputFile: process.argv[2] || 'result.json',
  outputDir: 'output',
  templateFile: 'template.yml',
  photosDir: 'photos',
  processedFile: 'data/processed.json'
};

// Счетчики для статистики
const stats = {
  processed: 0,
  errors: 0,
  skipped: 0,
  merged: 0
};

// Массивы для отслеживания ID постов
const processedIds = [];
const failedIds = [];

// Буфер для хранения сообщений для возможного слияния
let messageBuffer = [];
const MERGE_TIME_THRESHOLD = 10; // секунды

// Основная функция
async function processTelegramData() {
  logger.info('Starting processing Telegram data');
  
  // Загрузка шаблона YAML
  const templateContent = await fs.readFile(config.templateFile, 'utf8');
  
  // Создание выходной директории
  await fs.ensureDir(config.outputDir);
  
  // Сначала загружаем все сообщения в память для обработки слияния
  logger.info('Loading messages...');
  const allMessages = [];
  
  const pipeline = chain([
    fs.createReadStream(config.inputFile),
    parser(),
    pick({ filter: 'messages' }),
    streamArray()
  ]);
  
  pipeline.on('data', (data) => {
    allMessages.push(data.value);
    // Log progress every 100 messages during loading
    if (allMessages.length % 100 === 0) {
      logger.info(`Loading... ${allMessages.length} messages loaded so far`);
    }
  });
  
  pipeline.on('end', async () => {
    try {
      logger.info(`Stream ended. Loaded ${allMessages.length} messages total`);
      
      // Обрабатываем сообщения с учетом возможного слияния
      const processedMessages = await mergeMessages(allMessages);
      logger.info(`After merging: ${processedMessages.length} messages to process`);
      
      // Обработка сообщений по чанкам (не больше 50 за раз)
      const CHUNK_SIZE = 50;
      logger.info(`Starting to process ${processedMessages.length} messages in chunks of ${CHUNK_SIZE}...`);
      
      for (let i = 0; i < processedMessages.length; i += CHUNK_SIZE) {
        const chunk = processedMessages.slice(i, i + CHUNK_SIZE);
        const chunkNumber = Math.floor(i / CHUNK_SIZE) + 1;
        const totalChunks = Math.ceil(processedMessages.length / CHUNK_SIZE);
        
        logger.info(`Processing chunk ${chunkNumber}/${totalChunks} (messages ${i + 1}-${Math.min(i + CHUNK_SIZE, processedMessages.length)})`);
        
        // Обрабатываем текущий чанк параллельно
        const chunkPromises = chunk.map(message =>
          processMessage(message, templateContent)
            .then(() => {
              stats.processed++;
              processedIds.push(message.id);
              
              // Логирование прогресса каждые 10 сообщений
              if (stats.processed % 10 === 0) {
                logger.info(`Processed ${stats.processed}/${processedMessages.length} messages`);
              }
            })
            .catch((error) => {
              stats.errors++;
              failedIds.push({
                id: message.id,
                reason: 'processing_error',
                error: error.message
              });
              logger.error(`Error processing message ${message.id}: ${error.message}`);
            })
        );
        
        // Ждем завершения текущего чанка перед переходом к следующему
        await Promise.all(chunkPromises);
        logger.info(`Chunk ${chunkNumber}/${totalChunks} completed`);
      }
      
      logger.info('All messages processed');
      
      await finalizeProcessing();
      
      // Закрываем транспорты Winston и завершаем процесс
      logger.on('finish', () => {
        process.exit(0);
      });
      logger.end();
    } catch (error) {
      logger.error(`Fatal error in pipeline end handler: ${error.message}`);
      logger.error(error.stack);
      logger.on('finish', () => {
        process.exit(1);
      });
      logger.end();
    }
  });
  
  // Обработка ошибок
  pipeline.on('error', (error) => {
    logger.error(`Pipeline error: ${error.message}`);
    process.exit(1);
  });
}

// Функция слияния сообщений
async function mergeMessages(messages) {
  const merged = [];
  let i = 0;
  
  while (i < messages.length) {
    const current = messages[i];
    
    // Проверяем, есть ли следующее сообщение для возможного слияния
    if (i + 1 < messages.length) {
      const next = messages[i + 1];
      const mergedMessage = tryMergeMessages(current, next);
      
      if (mergedMessage) {
        merged.push(mergedMessage);
        stats.merged++;
        logger.debug(`Merged messages ${current.id} and ${next.id}`);
        i += 2; // Пропускаем оба сообщения
        continue;
      }
    }
    
    // Если слияние не произошло, добавляем текущее сообщение
    // Пропускаем только если нет ни текста, ни фото
    if (!current.text && !current.photo) {
      stats.skipped++;
      failedIds.push({
        id: current.id,
        reason: 'missing_text_and_photo'
      });
    } else {
      merged.push(current);
    }
    
    i++;
  }
  
  return merged;
}

// Функция попытки слияния двух сообщений
function tryMergeMessages(msg1, msg2) {
  // Проверяем временную разницу
  const date1 = new Date(msg1.date);
  const date2 = new Date(msg2.date);
  const timeDiff = Math.abs(date2 - date1) / 1000; // в секундах
  
  if (timeDiff > MERGE_TIME_THRESHOLD) {
    return null;
  }
  
  // Случай 1: первое сообщение только с фото, второе с текстом
  if (msg1.photo && !msg1.text && msg2.text) {
    return {
      ...msg2,
      photo: msg1.photo,
      mergedFrom: [msg1.id, msg2.id]
    };
  }
  
  // Случай 2: первое сообщение с текстом, второе только с фото
  if (msg1.text && msg2.photo && !msg2.text) {
    return {
      ...msg1,
      photo: msg2.photo,
      mergedFrom: [msg1.id, msg2.id]
    };
  }
  
  // Случай 3: оба с текстом, но один без фото
  if (msg1.text && msg2.text) {
    if (msg1.photo && !msg2.photo) {
      // Первое с фото, второе без - объединяем текст
      return {
        ...msg1,
        text: msg1.text + '\n\n' + msg2.text,
        mergedFrom: [msg1.id, msg2.id]
      };
    }
    if (!msg1.photo && msg2.photo) {
      // Первое без фото, второе с фото - объединяем текст
      return {
        ...msg2,
        text: msg1.text + '\n\n' + msg2.text,
        mergedFrom: [msg1.id, msg2.id]
      };
    }
  }
  
  return null;
}

// Функция финализации обработки
async function finalizeProcessing() {
  logger.info('Finalizing processing...');
  logger.info(`Statistics: processed=${stats.processed}, errors=${stats.errors}, skipped=${stats.skipped}, merged=${stats.merged}`);
  
  // Сохранение результатов в processed.json
  const results = {
    timestamp: new Date().toISOString(),
    statistics: {
      total: stats.processed + stats.errors + stats.skipped,
      processed: stats.processed,
      errors: stats.errors,
      skipped: stats.skipped,
      merged: stats.merged
    },
    processedIds: processedIds,
    failedIds: failedIds
  };
  
  try {
    await fs.ensureDir('data');
    await fs.writeJson(config.processedFile, results, { spaces: 2 });
    logger.info(`Results saved to ${config.processedFile}`);
  } catch (error) {
    logger.error(`Failed to save ${config.processedFile}: ${error.message}`);
  }
  
  logger.info('Processing completed successfully');
}

// Функция обработки отдельного сообщения
async function processMessage(message, templateContent) {
  logger.debug(`Processing message ${message.id}...`);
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
  
  logger.debug(`Successfully processed message ${message.id} to ${postPath}`);
}

// Запуск скрипта
processTelegramData().catch(error => {
  logger.error(`Unhandled error: ${error.message}`);
  process.exit(1);
});