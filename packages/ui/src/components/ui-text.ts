// The text the shared components show by themselves. The app hands over its translator; without
// one they stay in English.
let translator: (text: string) => string = (text) => text;

export function setUiTranslator(next: (text: string) => string): void {
  translator = next;
}

export const uiText = (text: string): string => translator(text);
