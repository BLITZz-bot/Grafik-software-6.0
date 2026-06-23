import subprocess

def start_hotspot(ssid="PhotoShare", password="12345678"):
    """
    Starts Windows Wi-Fi hotspot using netsh.
    Must run with administrator privileges.
    """
    try:
        # Configure hosted network
        subprocess.run(
            f'netsh wlan set hostednetwork mode=allow ssid="{ssid}" key="{password}"',
            shell=True,
            check=True
        )

        # Start Wi-Fi hotspot
        subprocess.run(
            "netsh wlan start hostednetwork",
            shell=True,
            check=True
        )

        return True

    except subprocess.CalledProcessError:
        return False


def stop_hotspot():
    """Stops the Wi-Fi hotspot."""
    subprocess.run(
        "netsh wlan stop hostednetwork",
        shell=True
    )
