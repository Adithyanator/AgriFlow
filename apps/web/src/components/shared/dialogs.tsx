import { useRef, useEffect, type ReactNode } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
type Props = {
  title: string;
  onClose: () => void;
  children: ReactNode;
  drawer?: boolean;
};
export function FormDialog({ title, onClose, children, drawer }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      aria-label={title}
      ref={ref}
      onCancel={onClose}
      className={
        drawer ? "ml-auto! mr-0! rounded-none! h-dvh max-h-dvh! max-w-sm" : ""
      }
    >
      <div className="flex justify-between items-center mb-5">
        <h2>{title}</h2>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Close"
          onClick={onClose}
        >
          <X />
        </Button>
      </div>
      {children}
    </dialog>
  );
}
export function DetailDrawer(props: Props) {
  return <FormDialog {...props} drawer />;
}
export function ConfirmDialog({
  confirm,
  ...props
}: Props & { confirm: () => void }) {
  return (
    <FormDialog {...props}>
      {props.children}
      <div className="flex justify-end mt-4 gap-2">
        <Button variant="outline" onClick={props.onClose}>
          Cancel
        </Button>
        <Button onClick={confirm}>Confirm</Button>
      </div>
    </FormDialog>
  );
}
