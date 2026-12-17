// Eigene Datei (ohne React), weil das Grundgerüst auf dem Server sie braucht. Der Rest steht in theme.ts.

/** Speicherplatz der Wahl und zugleich Name des Ereignisses "geändert". */
export const THEME_KEY = "laurive:theme";

/**
 * Läuft ganz oben in der Seite, noch vor dem ersten Bild – sonst würde es kurz weiß aufblitzen.
 * Danach passt es auf: Wahl geändert (hier oder in einem anderen Tab) oder Handy umgestellt.
 * Das Schild "theme-color" (Farbe der Leiste oben am Handy) legt es selbst an, damit React es nicht zurücksetzt.
 */
export const themeScript = `(function(){
var d=document.documentElement,q=matchMedia("(prefers-color-scheme: dark)"),m=document.createElement("meta");
m.name="theme-color";document.head.appendChild(m);
function a(){var t=null;try{t=localStorage.getItem("${THEME_KEY}")}catch(e){}
var k=t==="dark"||(t!=="light"&&q.matches);d.dataset.theme=k?"dark":"light";m.content=k?"#000000":"#ffffff"}
a();q.addEventListener("change",a);addEventListener("storage",a);addEventListener("${THEME_KEY}",a)})()`;
