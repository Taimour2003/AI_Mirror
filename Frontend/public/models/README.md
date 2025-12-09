/**
 * Face-API.js Models Setup Guide
 * 
 * The models directory needs to contain the following files from face-api.js:
 * - tiny_face_detector_model-weights_manifest.json
 * - tiny_face_detector_model-weights_shard1
 * - face_expression_model-weights_manifest.json
 * - face_expression_model-weights_shard1
 * 
 * Installation Steps:
 * 
 * 1. Install face-api.js package:
 *    npm install face-api.js
 * 
 * 2. Copy models from node_modules to public/models:
 *    cp -r node_modules/face-api.js/dist/models/* public/models/
 * 
 * Or manually:
 * 3. Download models from:
 *    https://github.com/vladmandic/face-api/tree/master/model
 * 
 * 4. Place them in: public/models/
 * 
 * The models will be loaded by VideoDisplay.tsx from /models path
 */
