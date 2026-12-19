import {
  useRef,
  useState,
  type ReactNode,
  type ChangeEventHandler,
  type PointerEvent,
} from "react";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
export function FormField({
  label,
  error,
  children,
}: {
  label: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <label className="grid gap-1.5">
      {label}
      {children}
      {error && (
        <span className="text-danger" role="alert">
          {error}
        </span>
      )}
    </label>
  );
}
export function SearchInput({
  value,
  onChange,
  placeholder = "Search records",
}: {
  value: string;
  onChange: (s: string) => void;
  placeholder?: string;
}) {
  return (
    <label className="flex items-center relative min-w-0">
      <Search size={16} className="absolute left-3 text-secondary" />
      <input
        className="w-full pl-9!"
        type="search"
        aria-label={placeholder}
        placeholder={placeholder}
        maxLength={100}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}
export function FilterBar({ children }: { children: ReactNode }) {
  return <div className="flex gap-2 items-center flex-wrap">{children}</div>;
}
export function DateRangePicker({
  from,
  to,
  onChange,
}: {
  from: string;
  to: string;
  onChange: (start: string, end: string) => void;
}) {
  return (
    <FilterBar>
      <input
        type="date"
        aria-label="From"
        max={to}
        value={from}
        onChange={(e) => onChange(e.target.value, to)}
      />
      <input
        type="date"
        aria-label="To"
        min={from}
        value={to}
        onChange={(e) => onChange(from, e.target.value)}
      />
    </FilterBar>
  );
}
export function FileUpload({
  accept,
  name,
  onChange,
}: {
  accept: string;
  name: string;
  onChange?: ChangeEventHandler<HTMLInputElement>;
}) {
  return <input type="file" name={name} accept={accept} onChange={onChange} />;
}
export function PhotoCapture({
  onChange,
}: {
  onChange: ChangeEventHandler<HTMLInputElement>;
}) {
  return (
    <input
      aria-label="Capture field photo"
      type="file"
      capture="environment"
      accept="image/png,image/jpeg"
      onChange={onChange}
    />
  );
}
export function SignaturePad({
  onChange,
}: {
  onChange: (value: string) => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [drawing, setDrawing] = useState(false);
  function draw(e: PointerEvent<HTMLCanvasElement>, start: boolean) {
    const el = e.currentTarget,
      c = el.getContext("2d")!,
      r = el.getBoundingClientRect();
    const x = ((e.clientX - r.left) * el.width) / r.width,
      y = ((e.clientY - r.top) * el.height) / r.height;
    if (start) {
      el.setPointerCapture(e.pointerId);
      setDrawing(true);
      c.beginPath();
      c.moveTo(x, y);
    } else if (drawing) {
      c.lineTo(x, y);
      c.lineWidth = 3;
      c.stroke();
    }
  }
  return (
    <div className="stack">
      <canvas
        ref={ref}
        width={600}
        height={200}
        aria-label="Draw signature or type your name below"
        className="w-full touch-none border rounded-lg"
        onPointerDown={(e) => draw(e, true)}
        onPointerMove={(e) => draw(e, false)}
        onPointerUp={(e) => {
          setDrawing(false);
          onChange(e.currentTarget.toDataURL());
        }}
        onPointerCancel={() => setDrawing(false)}
      />
      <input
        aria-label="Typed signature"
        placeholder="Or type your name"
        onChange={(e) => onChange(e.target.value)}
      />
      <Button
        type="button"
        variant="outline"
        onClick={() => {
          ref.current?.getContext("2d")?.clearRect(0, 0, 600, 200);
          onChange("");
        }}
      >
        Clear drawing
      </Button>
    </div>
  );
}
