import { Link } from "@tanstack/react-router"
import { useReady } from "../lib/ready"
import { Btn, Icon } from "./ui"

export function NotFound() {
  useReady()
  return (
    <div className="page page-404">
      <h1>Page not found</h1>
      <p className="lede">Check the URL. The page may have moved when Jot switched to path-based URLs.</p>
      <Btn render={<Link to="/" />}>
        <Icon name="home" size={15} />
        <span>Go to the home page</span>
      </Btn>
    </div>
  )
}
