const { contextBridge, ipcRenderer } = require('electron');

const on = (channel) => (cb) => {
  const fn = (_e, data) => cb(data);
  ipcRenderer.on(channel, fn);
  return () => ipcRenderer.removeListener(channel, fn);
};

contextBridge.exposeInMainWorld('cloudpet', {
  // pet overlay
  onDisplay: on('pet:display'),
  onWindows: on('pet:windows'),
  onOpenChat: on('pet:openChat'),
  requestDisplay: () => ipcRenderer.invoke('pet:requestDisplay'),
  ignoreMouse: (ignore) => ipcRenderer.send('pet:ignoreMouse', ignore),
  focus: () => ipcRenderer.send('pet:focus'),
  blur: () => ipcRenderer.send('pet:blur'),

  // settings
  getSettings: () => ipcRenderer.invoke('settings:get'),
  setSettings: (patch) => ipcRenderer.invoke('settings:set', patch),
  onSettings: on('settings:changed'),
  clearMemory: () => ipcRenderer.invoke('memory:clear'),
  appInfo: () => ipcRenderer.invoke('app:info'),
  openExternal: (url) => ipcRenderer.invoke('app:openExternal', url),

  // account
  signUp: (data) => ipcRenderer.invoke('auth:signup', data),
  logIn: (data) => ipcRenderer.invoke('auth:login', data),
  logout: () => ipcRenderer.invoke('auth:logout'),

  // brain
  brainStatus: () => ipcRenderer.invoke('brain:status'),
  installOllama: () => ipcRenderer.invoke('brain:installOllama'),
  pullModel: (model) => ipcRenderer.invoke('brain:pull', model),
  onPullProgress: on('brain:pullProgress'),
  // conversations
  listChats: () => ipcRenderer.invoke('chats:list'),
  getChat: (id) => ipcRenderer.invoke('chats:get', id),
  newChat: () => ipcRenderer.invoke('chats:new'),
  deleteChat: (id) => ipcRenderer.invoke('chats:delete', id),
  rate: (data) => ipcRenderer.invoke('chats:rate', data),
  exportFeedback: () => ipcRenderer.invoke('feedback:export'),
  feedbackStats: () => ipcRenderer.invoke('feedback:stats'),
  phoneInfo: () => ipcRenderer.invoke('phone:info'),
  phoneEnable: () => ipcRenderer.invoke('phone:enable'),
  chat: (payload) => ipcRenderer.invoke('brain:chat', payload),
  warmup: () => ipcRenderer.send('brain:warmup'),
  abortChat: (id) => ipcRenderer.send('brain:abort', id),
  onChatChunk: on('brain:chunk'),

  // speech
  transcribe: (audio) => ipcRenderer.invoke('stt:transcribe', audio),
  onSttProgress: on('stt:progress'),

  // used only by the hidden speech window
  stt: {
    onJob: on('stt:job'),
    result: (r) => ipcRenderer.send('stt:result', r),
    progress: (p) => ipcRenderer.send('stt:progress', p),
  },
});
