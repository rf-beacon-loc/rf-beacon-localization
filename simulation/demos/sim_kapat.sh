#!/bin/bash
# Simulasyonla ilgili tum surecleri kapatir
for pat in launch.py "gz sim" arducopter micro_ros_agent rviz2 mavproxy.py parameter_bridge robot_state_publisher topic_tools/relay "ros2 launch" gps_kes_demo; do
  for p in $(pgrep -f "$pat"); do [ "$p" != "$$" ] && kill -9 "$p" 2>/dev/null; done
done
sleep 1
echo "Kalan: $(ps -eo comm | grep -c -E 'arducopter|mavproxy|^gz|rviz2')"
