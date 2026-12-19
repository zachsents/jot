import { Link } from "@tanstack/react-router"
import { useReady } from "../lib/ready"
import { Btn, Icon } from "./ui"

export function NotFound() {
  useReady()
  return (
    <div className="page page-404">
      <h1>Nothing here</h1>
      <p className="lede">This page doesn't exist. It may have moved when the site got real paths.</p>
      <Btn render={<Link to="/" />}>
        <Icon name="home" size={15} />
        <span>Go to the overview</span>
      </Btn>
    </div>
  )
}
