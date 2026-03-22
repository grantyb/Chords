import { createRoute, Link, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { rootRoute } from "./__root";
import { signIn } from "../lib/api";

export const signInRoute = createRoute({
	getParentRoute: () => rootRoute,
	path: "/signin",
	component: SignInPage,
});

function SignInPage() {
	const router = useRouter();
	const [email, setEmail] = useState("");
	const [password, setPassword] = useState("");
	const [error, setError] = useState("");
	const [loading, setLoading] = useState(false);

	const handleSubmit = async (e: React.FormEvent) => {
		e.preventDefault();
		setError("");
		setLoading(true);
		try {
			await signIn(email, password);
			await router.invalidate();
			router.navigate({ to: "/" });
		} catch (err) {
			setError(err instanceof Error ? err.message : "Sign in failed");
		} finally {
			setLoading(false);
		}
	};

	return (
		<div className="auth-page">
			<h1 className="auth-title">Sign in</h1>
			<form className="auth-form" onSubmit={handleSubmit}>
				{error && <p className="auth-error">{error}</p>}
				<label className="auth-field">
					<span className="auth-label">Email</span>
					<input
						className="auth-input"
						type="email"
						value={email}
						onChange={(e) => setEmail(e.target.value)}
						autoFocus
						required
					/>
				</label>
				<label className="auth-field">
					<span className="auth-label">Password</span>
					<input
						className="auth-input"
						type="password"
						value={password}
						onChange={(e) => setPassword(e.target.value)}
						required
					/>
				</label>
				<button className="auth-button" type="submit" disabled={loading}>
					{loading ? "Signing in..." : "Sign in"}
				</button>
			</form>
			<p className="auth-footer">
				Don't have an account? <Link to="/signup" className="auth-link">Create one</Link>
			</p>
		</div>
	);
}
