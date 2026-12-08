export function readBase64File(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () =>
      reject(new Error('The selected file could not be read.'));
    reader.onload = () => {
      if (typeof reader.result !== 'string')
        reject(new Error('The selected file could not be read.'));
      else resolve(reader.result.slice(reader.result.indexOf(',') + 1));
    };
    reader.readAsDataURL(file);
  });
}
