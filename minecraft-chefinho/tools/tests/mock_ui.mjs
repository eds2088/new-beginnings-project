// Mock de @minecraft/server-ui: formulários respondem de forma síncrona com as seleções enfileiradas em T.next.
export const T = { next: [], log: [] };

function thenable(result) {
  return {
    then(cb) { try { cb(result); } catch (e) { this.err = e; } return this; },
    catch(cb) { if (this.err) cb(this.err); return this; },
  };
}

export class ActionFormData {
  constructor() { this.t = ""; this.b = ""; this.buttons = []; }
  title(t) { this.t = t; return this; }
  body(b) { this.b = b; return this; }
  button(text) { this.buttons.push(String(text).split("\n")[0].replace(/§./g, "")); return this; }
  label() { return this; }
  divider() { return this; }
  header() { return this; }
  show() {
    T.log.push({ title: this.t, body: this.b, buttons: this.buttons });
    if (!T.next.length) return thenable({ canceled: true, selection: undefined });
    return thenable({ canceled: false, selection: T.next.shift() });
  }
}
export class MessageFormData extends ActionFormData { button1(t) { return this.button(t); } button2(t) { return this.button(t); } }
export class ModalFormData extends ActionFormData { dropdown() { return this; } slider() { return this; } toggle() { return this; } textField() { return this; } submitButton() { return this; } }
