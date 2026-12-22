"""Offline check of historical and reconstructed source trees. Run from repository root."""
import subprocess
def git(*args):
    return subprocess.check_output(["git",*args],text=True).strip()

print("Upstream historical snapshot:")
print(git("show","-s","--format=%H %ci %s","2335e4282c0c1d9652189bbd878b3ae12e159f23"))
cutoff="2024-05-31T23:59:59+08:00"
print("Commits at or before",cutoff,git("rev-list","--count","--until="+cutoff,"2335e4282c0c1d9652189bbd878b3ae12e159f23"))
print("Course reconstruction changes versus the later source base:")
print(git("diff","--stat","6ddd5e8ccfa17e08d4e8de002b07ad5081fee567","3898c75afbfdc0f9ae623ae540475b61e650caf3"))
