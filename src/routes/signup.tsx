import { createRoute, Link, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { rootRoute } from "./__root";
import { signUp } from "../lib/api";

export const signUpRoute = createRoute({
	getParentRoute: () => rootRoute,
	path: "/signup",
	component: SignUpPage,
});

function SignUpPage() {
	const router = useRouter();
	const [email, setEmail] = useState("");
	const [password, setPassword] = useState("");
	const [confirm, setConfirm] = useState("");
	const [error, setError] = useState("");
	const [loading, setLoading] = useState(false);

	const handleSubmit = async (e: React.FormEvent) => {
		e.preventDefault();
		setError("");
		if (password !== confirm) {
			setError("Passwords do not match");
			return;
		}
		setLoading(true);
		try {
			await signUp(email, password);
			await router.invalidate();
			router.navigate({ to: "/" });
		} catch (err) {
			setError(err instanceof Error ? err.message : "Sign up failed");
		} finally {
			setLoading(false);
		}
	};

	return (
		<div className="auth-page">
			<h1 className="auth-title">Create account</h1>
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
					<span className="auth-label">Password (min 8 characters)</span>
					<input
						className="auth-input"
						type="password"
						value={password}
						onChange={(e) => setPassword(e.target.value)}
						minLength={8}
						required
					/>
				</label>
				<label className="auth-field">
					<span className="auth-label">Confirm password</span>
					<input
						className="auth-input"
						type="password"
						value={confirm}
						onChange={(e) => setConfirm(e.target.value)}
						minLength={8}
						required
					/>
				</label>
				<button className="auth-button" type="submit" disabled={loading}>
					{loading ? "Creating account..." : "Create account"}
				</button>
			</form>
			<p className="auth-footer">
				Already have an account? <Link to="/signin" className="auth-link">Sign in</Link>
			</p>
		</div>
	);
}
