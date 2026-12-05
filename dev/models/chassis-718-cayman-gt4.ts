// The Porsche 718 Cayman GT4 (982)'s chassis (stage C8c): struts at all four corners, toe links at the rear, the engine
// between the cabin and the rear axle.

import { defineModel } from '../model-api.ts';
import { chassisViewer } from '../chassis-viewer.ts';

export default defineModel(chassisViewer('porsche-718-cayman-gt4', 'Шасі Porsche 718 Cayman GT4 (982)'));
