'use strict';
/* Puente simulado para fotografiar la interfaz real sin tocar la pantalla, los ajustes ni la IA. */
const { contextBridge } = require('electron');
const PIXEL = '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAAMCAgICAgMCAgIDAwMDBAYEBAQEBAgGBgUGCQgKCgkICQkKDA8MCgsOCwkJDRENDg8QEBEQCgwSExIQEw8QEBD/yQALCAABAAEBAREA/8wABgAQEAX/2gAIAQEAAD8A0s8g/9k=';
const STATUS = { provider: 'gemini', providerName: 'Gemini', model: 'ejemplo', models: [], hasKey: { gemini: true, claude: false }, ready: true };
const QUESTIONS = {
  tema: 'Subducción de placas',
  preguntas: [
    { pregunta: '¿Qué ocurre con la placa de Nazca frente a la costa de Chile?', alternativas: ['Se separa de la placa Sudamericana', 'Se hunde bajo la placa Sudamericana', 'Se desliza sobre la placa Sudamericana', 'Permanece inmóvil'], correcta: 1, explicacion: 'La placa de Nazca, oceánica y más densa, se hunde bajo la Sudamericana. A ese proceso se le llama subducción.' },
    { pregunta: '¿Qué relación tiene la subducción con los volcanes?', alternativas: ['Ninguna', 'Favorece que se forme magma', 'Los apaga', 'Los traslada al mar'], correcta: 1, explicacion: 'El agua de la placa que se hunde ayuda a fundir el manto.' },
    { pregunta: '¿Dónde se acumula la energía de los grandes terremotos?', alternativas: ['En la atmósfera', 'En el contacto entre las placas', 'En los volcanes', 'En la superficie del mar'], correcta: 1, explicacion: 'Las placas quedan trabadas en su contacto.' },
  ],
};
const nada = () => {};
contextBridge.exposeInMainWorld('tiza', {
  setPassthrough: nada, focus: nada, saveSettings: nada, openFolder: nada, hide: nada, quit: nada, watch: nada, onScreenChanged: nada, onCursor: nada, onCommand: nada,
  captureScreen: async () => PIXEL, captureSave: async () => ({}), exportPdf: async () => ({}),
  loadSettings: async () => ({ visto: true, names: 'Ana\nBenjamín\nCamila\nDiego\nElisa\nFelipe\nGabriela\nHugo\nIgnacia' }),
  info: async () => ({ version: '', shortcuts: [], captures: 0 }),
  ai: async (op) => ({ ok: true, data: op === 'questions' ? QUESTIONS : STATUS }),
});
