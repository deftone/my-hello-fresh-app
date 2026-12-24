export function Bald({ titel, text }: { titel: string; text: string }) {
  return (
    <>
      <h1>{titel}</h1>
      <p className="bald">{text}</p>
    </>
  )
}
