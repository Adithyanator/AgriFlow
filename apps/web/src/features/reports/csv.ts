export function csv(rows: (string | number)[][]) {
  return (
    "\uFEFF" +
    rows
      .map((row) =>
        row
          .map((cell) => {
            const value = String(cell);
            const safe =
              /^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(value) &&
              !/^-[0-9]+(\.\d+)?$/.test(value)
                ? "'" + value
                : value;
            return '"' + safe.replaceAll('"', '""') + '"';
          })
          .join(","),
      )
      .join("\r\n")
  );
}
