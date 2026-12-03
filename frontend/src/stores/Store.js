export class Store {
  constructor(initialState = {}) {
    this.state = { ...initialState };
    this.listeners = new Set();
  }

  getState() {
    return this.state;
  }

  setState(partialState) {
    if (!partialState) return;

    const nextState = typeof partialState === 'function'
      ? partialState(this.state)
      : partialState;

    if (!nextState || typeof nextState !== 'object') return;

    this.state = { ...this.state, ...nextState };
    this.listeners.forEach((listener) => listener(this.state));
  }

  subscribe(listener) {
    if (typeof listener !== 'function') return () => {};
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
}
