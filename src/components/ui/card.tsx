import * as React from "react"
import { cn } from "@/lib/utils"

// ---------------------------------------------------------------------------
// Density pass, turn 3 "Borderless": a Card no longer draws a border or a
// drop shadow — it separates from the canvas by its raised fill alone. This
// one line is what propagates the borderless treatment to every screen that
// wasn't individually redesigned. Call sites that want a hairline back must
// now ask for it explicitly.
//
// THE BODY LOOK (1 Jan 2027, his pick): every card is the same glass, a lit top edge and a soft shadow (.body-panel in
// index.css, in the components layer so a call site's own fill or radius still wins).
// ---------------------------------------------------------------------------

function Card({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card"
      className={cn("body-panel text-card-foreground", className)}
      {...props}
    />
  )
}

function CardHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-header"
      className={cn("flex flex-col gap-1.5 p-6", className)}
      {...props}
    />
  )
}

function CardTitle({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-title"
      className={cn("leading-none font-semibold", className)}
      {...props}
    />
  )
}

function CardDescription({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-description"
      className={cn("text-muted-foreground text-sm", className)}
      {...props}
    />
  )
}

function CardContent({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-content"
      className={cn("px-6 pb-6", className)}
      {...props}
    />
  )
}

function CardFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-footer"
      className={cn("flex items-center px-6 pb-6", className)}
      {...props}
    />
  )
}

export { Card, CardHeader, CardFooter, CardTitle, CardDescription, CardContent }
