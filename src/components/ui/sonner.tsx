import { Toaster as Sonner } from "sonner";

type ToasterProps = React.ComponentProps<typeof Sonner>;

const Toaster = ({ ...props }: ToasterProps) => {
  return (
    <Sonner
      className="toaster group"
      position="bottom-right"
      toastOptions={{
        classNames: {
          toast:
            "group toast group-[.toaster]:rounded-md group-[.toaster]:border group-[.toaster]:border-border-strong group-[.toaster]:bg-card group-[.toaster]:font-sans group-[.toaster]:text-sm group-[.toaster]:text-foreground group-[.toaster]:shadow-md",
          title: "group-[.toast]:font-medium",
          description: "group-[.toast]:text-muted-foreground",
          actionButton:
            "group-[.toast]:rounded-sm group-[.toast]:bg-primary group-[.toast]:text-primary-foreground",
          cancelButton:
            "group-[.toast]:rounded-sm group-[.toast]:bg-secondary group-[.toast]:text-secondary-foreground",
          success:
            "group-[.toaster]:border-l-2 group-[.toaster]:border-l-success [&_[data-icon]]:text-success",
          error:
            "group-[.toaster]:border-l-2 group-[.toaster]:border-l-destructive [&_[data-icon]]:text-destructive",
          warning:
            "group-[.toaster]:border-l-2 group-[.toaster]:border-l-warning [&_[data-icon]]:text-warning",
          info: "group-[.toaster]:border-l-2 group-[.toaster]:border-l-info [&_[data-icon]]:text-info",
        },
      }}
      {...props}
    />
  );
};

export { Toaster };
