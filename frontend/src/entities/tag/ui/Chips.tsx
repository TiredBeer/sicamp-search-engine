export function Chips({ names }: { names: string[] }) {
  return (
    <>
      {names.map((name) => (
        <span className="tag" key={name}>
          {name}
        </span>
      ))}
    </>
  );
}
