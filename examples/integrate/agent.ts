// A stand-in for the agent so the example runs on its own: it logs what it gets on the page and approves
// every ?action. In a real host, send() and ask() go over your connection to the model.
const log = document.querySelector<HTMLElement>("#log")!
export const sent: object[] = []
export const agent = {
  send(msg: object) {
    sent.push(msg)
    log.textContent += JSON.stringify(msg) + "\n"
  },
  async ask(msg: object) {
    this.send(msg)
    return true
  },
}
