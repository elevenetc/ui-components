export function errorMessage(error: unknown): HTMLElement {
  const message = document.createElement('p');
  message.className = 'error';
  message.textContent = `Error: ${(error as Error).message}`;
  return message;
}
