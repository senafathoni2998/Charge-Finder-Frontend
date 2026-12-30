/** Lets somebody keep this as a file on their device. */
export const saveJson = (name: string, content: unknown) => {
  const file = new Blob([`${JSON.stringify(content, null, 2)}\n`], {
    type: "application/json",
  });
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  // Some browsers first ask where to put it, and only then read it.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
};
