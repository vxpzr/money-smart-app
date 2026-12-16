import { PageTransition } from "@/components/motion"

// Templates re-mount on every navigation, so each page gets an entrance animation.
export default function Template({ children }: { children: React.ReactNode }) {
  return <PageTransition>{children}</PageTransition>
}
