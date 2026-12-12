const { contextBridge, ipcRenderer } = require('electron');
const ecoute = canal => cb => { const f = (e, x) => cb(x); ipcRenderer.on(canal, f); return () => ipcRenderer.removeListener(canal, f); };
contextBridge.exposeInMainWorld('NC', {
  reglages: () => ipcRenderer.invoke('reglages:lire'),
  sauver: r => ipcRenderer.invoke('reglages:ecrire', r),
  outilsManquants: () => ipcRenderer.invoke('outils:manquants'),
  installerOutils: () => ipcRenderer.invoke('outils:installer'),
  surOutils: ecoute('outils:prog'),
  choisirFichier: () => ipcRenderer.invoke('choisir:fichier'),
  choisirJournaux: () => ipcRenderer.invoke('choisir:journaux'),
  analyser: opt => ipcRenderer.invoke('analyser', opt),
  surAnalyse: ecoute('analyse:prog'),
  image: t => ipcRenderer.invoke('image', t),
  arreter: () => ipcRenderer.invoke('arreter'),
  exporter: x => ipcRenderer.invoke('exporter', x),
  surExport: ecoute('export:prog'),
  ouvrirDossier: d => ipcRenderer.invoke('ouvrir:dossier', d),
  ouvrirLien: u => ipcRenderer.invoke('ouvrir:lien', u)
});
