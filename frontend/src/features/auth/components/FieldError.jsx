
export default function FieldError({ message, errors, name }) {
  const error = message ?? errors?.[name];

  const errorMessage = Array.isArray(error)
    ? error[0]
    : error;

  if (!errorMessage) return null;

  return (
    <p
      role="alert"
      className="mt-1.5 text-xs font-medium text-red-400"
    >
      {errorMessage}
    </p>
  );
}
