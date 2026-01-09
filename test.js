#!/usr/bin/env node

import fs from 'fs-extra';
import path from 'path';

// Импорт вспомогательных модулей
import { convertToMarkdown, extractTitle, extractHashtags, extractFirstLink } from './lib/markdown.js';
import { processImage } from './lib/image.js';
import { generateFolderName } from './lib/folder-name.js';
import { generateYaml } from './lib/yaml.js';

async function testWithExample() {
  console.log('Testing with data/example.json...\n');
  
  // Загрузка примера
  const example = await fs.readJson('data/example.json');
  const templateContent = await fs.readFile('template.yml', 'utf8');
  
  console.log('1. Testing markdown conversion:');
  const markdown = convertToMarkdown(example.text);
  console.log(markdown);
  console.log('\n---\n');
  
  console.log('2. Testing title extraction:');
  const title = extractTitle(example.text);
  console.log('Title:', title);
  console.log('\n---\n');
  
  console.log('3. Testing hashtags extraction:');
  const hashtags = extractHashtags(example.text);
  console.log('Hashtags:', hashtags);
  console.log('\n---\n');
  
  console.log('4. Testing link extraction:');
  const link = extractFirstLink(example.text);
  console.log('Link:', link);
  console.log('\n---\n');
  
  console.log('5. Testing folder name generation:');
  const folderName = await generateFolderName(example);
  console.log('Folder name:', folderName);
  console.log('\n---\n');
  
  console.log('6. Testing YAML generation:');
  const date = new Date(example.date);
  const yamlContent = generateYaml(example, date, templateContent);
  console.log(yamlContent);
  console.log('\n---\n');
  
  console.log('7. Testing full message processing:');
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const postPath = path.join('output', String(year), month, folderName);
  
  await fs.ensureDir(postPath);
  
  // Обработка изображения
  if (example.photo) {
    try {
      await processImage(example.photo, 'photos', postPath);
      console.log('✓ Image processed successfully');
    } catch (error) {
      console.log('✗ Image processing failed:', error.message);
    }
  }
  
  // Сохранение Markdown
  await fs.writeFile(path.join(postPath, 'index.md'), markdown);
  console.log('✓ Markdown file created');
  
  // Сохранение YAML
  await fs.writeFile(path.join(postPath, 'index.yml'), yamlContent);
  console.log('✓ YAML file created');
  
  console.log('\n✓ Test completed successfully!');
  console.log(`Output directory: ${postPath}`);
}

testWithExample().catch(error => {
  console.error('Test failed:', error);
  process.exit(1);
});