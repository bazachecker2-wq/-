import * as tf from '@tensorflow/tfjs';
import * as cocoSsd from '@tensorflow-models/coco-ssd';
import { Detection } from '../types';

let model: cocoSsd.ObjectDetection | null = null;

export const loadModel = async (): Promise<void> => {
  if (!model) {
    try {
        await tf.ready();
        // Switched from 'lite_mobilenet_v2' to 'mobilenet_v2' for higher accuracy
        model = await cocoSsd.load({
          base: 'mobilenet_v2' 
        });
        console.log('СИСТЕМА ЗРЕНИЯ: Нейросеть Загружена (High Accuracy)');
    } catch (e) {
        console.error("TFJS Load Error:", e);
    }
  }
};

export const detectObjects = async (
  video: HTMLVideoElement,
  threshold: number = 0.6
): Promise<Detection[]> => {
  // Ensure video is actually ready and has dimensions
  if (!model || video.readyState !== 4 || video.videoWidth === 0 || video.videoHeight === 0) return [];

  try {
      const predictions = await model.detect(video, 20, threshold);
      const timestamp = Date.now();

      return predictions.map((pred, index) => ({
        id: `${pred.class}-${index}`, // Simple ID generation
        class: pred.class,
        score: pred.score,
        bbox: pred.bbox,
        timestamp
      }));
  } catch (e) {
      console.warn("Detection skipped:", e);
      return [];
  }
};