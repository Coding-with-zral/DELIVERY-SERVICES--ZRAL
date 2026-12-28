import React from "react";

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: "" };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      message: error?.message || "Something went wrong while rendering this view."
    };
  }

  componentDidCatch(error, info) {
    console.error("UI ErrorBoundary caught:", error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="container page-section">
          <div className="panel">
            <h2 style={{ marginTop: 0 }}>Unable to load this screen</h2>
            <p style={{ color: "var(--text-muted)" }}>{this.state.message}</p>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                this.setState({ hasError: false, message: "" });
                window.location.href = "/";
              }}
            >
              Return home
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
