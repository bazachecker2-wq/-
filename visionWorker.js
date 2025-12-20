
// Этот воркер работает в отдельном потоке для обработки видеокадров,
// не блокируя основной поток интерфейса. Это обеспечивает плавность HUD
// и низкую задержку для критически важных систем, таких как аудио.

/**
 * Вспомогательная функция для конвертации Blob в строку base64.
 * @param {Blob} blob - Blob-объект изображения (например, JPEG).
 * @returns {Promise<string>} - Строка base64 без префикса data URL.
 */
const blobToBase64 = (blob) => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      // Результат содержит префикс "data:image/jpeg;base64,", который нужно удалить.
      const base64String = reader.result;
      resolve(base64String.split(',')[1]);
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
};

// Основной обработчик сообщений от главного потока.
self.onmessage = async (event) => {
  const { frameBitmap, jpegQuality } = event.data;

  // Убеждаемся, что получили кадр для обработки.
  if (!frameBitmap) {
    return;
  }

  // Создаем OffscreenCanvas (холст вне DOM) с размерами кадра.
  const canvas = new OffscreenCanvas(frameBitmap.width, frameBitmap.height);
  
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    console.error("VisionWorker: Не удалось получить 2D-контекст OffscreenCanvas.");
    frameBitmap.close(); // Освобождаем память
    return;
  }

  // Отрисовываем кадр на холсте.
  ctx.drawImage(frameBitmap, 0, 0);

  // После отрисовки битмап больше не нужен, освобождаем память.
  frameBitmap.close();

  try {
    // Конвертируем холст в Blob-объект формата JPEG с заданным качеством.
    const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: jpegQuality });
    
    // Конвертируем Blob в строку base64.
    const base64Data = await blobToBase64(blob);

    // Отправляем готовые данные обратно в основной поток.
    self.postMessage({ base64Data });
  } catch (e) {
    console.error("VisionWorker: Ошибка при конвертации кадра.", e);
  }
};
