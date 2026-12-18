"use client"

import * as React from "react"
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerOverlay,
  DrawerPortal,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer"
import { useIsMobile } from "@/hooks/use-mobile"
import { HugeiconsIcon } from "@hugeicons/react"
import { Cancel01Icon } from "@hugeicons/core-free-icons"

const ResponsiveDialogContext = React.createContext<{ isMobile: boolean }>({
  isMobile: false,
})

function useResponsiveDialog() {
  return React.useContext(ResponsiveDialogContext)
}

function Dialog({
  open,
  defaultOpen,
  onOpenChange,
  modal,
  disablePointerDismissal,
  onOpenChangeComplete,
  children,
  ...props
}: DialogPrimitive.Root.Props) {
  const isMobile = useIsMobile()
  const [uncontrolledOpen, setUncontrolledOpen] = React.useState(
    defaultOpen ?? false
  )
  const resolvedOpen = open !== undefined ? open : uncontrolledOpen

  const handleOpenChange = React.useCallback(
    (nextOpen: boolean, eventDetails: unknown) => {
      if (open === undefined) {
        setUncontrolledOpen(nextOpen)
      }
      onOpenChange?.(
        nextOpen,
        eventDetails as DialogPrimitive.Root.ChangeEventDetails
      )
    },
    [onOpenChange, open]
  )

  const contextValue = React.useMemo(() => ({ isMobile }), [isMobile])

  return (
    <ResponsiveDialogContext.Provider value={contextValue}>
      {isMobile ? (
        <Drawer
          showSwipeHandle
          swipeDirection="down"
          open={resolvedOpen}
          onOpenChange={handleOpenChange}
          modal={modal}
          disablePointerDismissal={disablePointerDismissal}
          onOpenChangeComplete={onOpenChangeComplete}
        >
          {children as React.ReactNode}
        </Drawer>
      ) : (
        <DialogPrimitive.Root
          data-slot="dialog"
          open={resolvedOpen}
          onOpenChange={handleOpenChange}
          modal={modal}
          disablePointerDismissal={disablePointerDismissal}
          onOpenChangeComplete={onOpenChangeComplete}
          {...props}
        >
          {children}
        </DialogPrimitive.Root>
      )}
    </ResponsiveDialogContext.Provider>
  )
}

function DialogTrigger({
  handle,
  ...props
}: DialogPrimitive.Trigger.Props) {
  const { isMobile } = useResponsiveDialog()

  if (isMobile) {
    return (
      <DrawerTrigger
        data-slot="dialog-trigger"
        {...(props as React.ComponentProps<typeof DrawerTrigger>)}
      />
    )
  }

  return (
    <DialogPrimitive.Trigger
      data-slot="dialog-trigger"
      handle={handle}
      {...props}
    />
  )
}

function DialogPortal({ ...props }: DialogPrimitive.Portal.Props) {
  const { isMobile } = useResponsiveDialog()

  if (isMobile) {
    return (
      <DrawerPortal
        data-slot="dialog-portal"
        {...(props as React.ComponentProps<typeof DrawerPortal>)}
      />
    )
  }

  return <DialogPrimitive.Portal data-slot="dialog-portal" {...props} />
}

function DialogClose({ ...props }: DialogPrimitive.Close.Props) {
  const { isMobile } = useResponsiveDialog()

  if (isMobile) {
    return (
      <DrawerClose
        data-slot="dialog-close"
        {...(props as React.ComponentProps<typeof DrawerClose>)}
      />
    )
  }

  return <DialogPrimitive.Close data-slot="dialog-close" {...props} />
}

function DialogOverlay({
  className,
  ...props
}: DialogPrimitive.Backdrop.Props) {
  const { isMobile } = useResponsiveDialog()

  if (isMobile) {
    return (
      <DrawerOverlay
        data-slot="dialog-overlay"
        className={className}
        {...(props as React.ComponentProps<typeof DrawerOverlay>)}
      />
    )
  }

  return (
    <DialogPrimitive.Backdrop
      data-slot="dialog-overlay"
      className={cn(
        "fixed inset-0 isolate z-50 bg-black/80 duration-100 supports-backdrop-filter:backdrop-blur-xs data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0",
        className
      )}
      {...props}
    />
  )
}

function DialogContent({
  className,
  children,
  showCloseButton = true,
  container,
  ...props
}: DialogPrimitive.Popup.Props & {
  showCloseButton?: boolean
  container?: DialogPrimitive.Portal.Props["container"]
}) {
  const { isMobile } = useResponsiveDialog()

  if (isMobile) {
    return (
      <DrawerContent
        data-slot="dialog-content"
        container={container}
        className={cn(
          "max-h-[calc(100dvh-2rem)] overflow-y-auto [&_[data-slot=drawer-content]]:relative [&_[data-slot=drawer-content]]:gap-4 [&_[data-slot=drawer-content]]:p-4",
          className
        )}
        {...(props as Omit<
          React.ComponentProps<typeof DrawerContent>,
          "className" | "container"
        >)}
      >
        {children}
        {showCloseButton && (
          <DrawerClose
            data-slot="dialog-close"
            render={
              <Button
                variant="ghost"
                className="absolute top-2 right-2"
                size="icon-sm"
              />
            }
          >
            <HugeiconsIcon icon={Cancel01Icon} strokeWidth={2} />
            <span className="sr-only">Close</span>
          </DrawerClose>
        )}
      </DrawerContent>
    )
  }

  return (
    <DialogPortal container={container}>
      <DialogOverlay />
      <DialogPrimitive.Popup
        data-slot="dialog-content"
        className={cn(
          "fixed top-1/2 left-1/2 z-50 grid w-full max-w-[calc(100%-2rem)] max-h-[calc(100dvh-2rem)] overflow-y-auto -translate-x-1/2 -translate-y-1/2 gap-4 rounded-xl bg-popover p-4 text-xs/relaxed text-popover-foreground ring-1 ring-foreground/10 duration-100 outline-none sm:max-w-sm data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95",
          className
        )}
        {...props}
      >
        {children}
        {showCloseButton && (
          <DialogPrimitive.Close
            data-slot="dialog-close"
            render={
              <Button
                variant="ghost"
                className="absolute top-2 right-2"
                size="icon-sm"
              />
            }
          >
            <HugeiconsIcon icon={Cancel01Icon} strokeWidth={2} />
            <span className="sr-only">Close</span>
          </DialogPrimitive.Close>
        )}
      </DialogPrimitive.Popup>
    </DialogPortal>
  )
}

function DialogHeader({ className, ...props }: React.ComponentProps<"div">) {
  const { isMobile } = useResponsiveDialog()

  return (
    <div
      data-slot="dialog-header"
      className={cn(
        "flex flex-col gap-1",
        isMobile && "text-center sm:text-left",
        className
      )}
      {...props}
    />
  )
}

function DialogFooter({
  className,
  showCloseButton = false,
  children,
  ...props
}: React.ComponentProps<"div"> & {
  showCloseButton?: boolean
}) {
  const { isMobile } = useResponsiveDialog()

  return (
    <div
      data-slot="dialog-footer"
      className={cn(
        "flex flex-col-reverse gap-2 sm:flex-row sm:justify-end",
        className
      )}
      {...props}
    >
      {children}
      {showCloseButton &&
        (isMobile ? (
          <DrawerClose render={<Button variant="outline" />}>Close</DrawerClose>
        ) : (
          <DialogPrimitive.Close render={<Button variant="outline" />}>
            Close
          </DialogPrimitive.Close>
        ))}
    </div>
  )
}

function DialogTitle({ className, ...props }: DialogPrimitive.Title.Props) {
  const { isMobile } = useResponsiveDialog()

  if (isMobile) {
    return (
      <DrawerTitle
        data-slot="dialog-title"
        className={className}
        {...(props as React.ComponentProps<typeof DrawerTitle>)}
      />
    )
  }

  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      className={cn("font-heading text-sm font-medium", className)}
      {...props}
    />
  )
}

function DialogDescription({
  className,
  ...props
}: DialogPrimitive.Description.Props) {
  const { isMobile } = useResponsiveDialog()

  if (isMobile) {
    return (
      <DrawerDescription
        data-slot="dialog-description"
        className={className}
        {...(props as React.ComponentProps<typeof DrawerDescription>)}
      />
    )
  }

  return (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      className={cn(
        "text-xs/relaxed text-muted-foreground *:[a]:underline *:[a]:underline-offset-3 *:[a]:hover:text-foreground",
        className
      )}
      {...props}
    />
  )
}

export {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
}
