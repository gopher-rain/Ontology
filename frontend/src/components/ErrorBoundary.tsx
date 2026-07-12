import { Component, type ReactNode } from 'react'
import { AlertCircle } from 'lucide-react'

interface Props {
  children: ReactNode
  fallback?: ReactNode
}

interface State {
  hasError: boolean
  error?: Error
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props)
    this.state = { hasError: false }
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error }
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback || (
        <div className="flex flex-col items-center justify-center h-full text-text-muted p-8">
          <AlertCircle className="h-10 w-10 text-accent-red mb-3" />
          <p className="text-[13px] text-text-primary font-medium mb-1">页面出现异常</p>
          <p className="text-[11px] text-text-muted">{this.state.error?.message}</p>
        </div>
      )
    }
    return this.props.children
  }
}