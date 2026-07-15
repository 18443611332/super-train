#!/usr/bin/env python3
"""
Open3D point cloud practice template.

Suggested environment:
    pip install open3d numpy

Example:
    python pointcloud_practice_template.py --input sample.pcd --voxel 0.1 --eps 0.5 --min-points 20
"""

from __future__ import annotations

import argparse
from pathlib import Path

import numpy as np

try:
    import open3d as o3d
except Exception as exc:  # noqa: BLE001
    raise SystemExit(
        "Open3D is not installed. Run: pip install open3d"
    ) from exc


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", required=True, help="Path to .pcd / .ply file")
    parser.add_argument("--voxel", type=float, default=0.1, help="Voxel size for downsampling")
    parser.add_argument("--eps", type=float, default=0.5, help="DBSCAN epsilon")
    parser.add_argument("--min-points", type=int, default=20, help="DBSCAN min points")
    parser.add_argument("--plane-dist", type=float, default=0.15, help="Plane segmentation distance threshold")
    return parser.parse_args()


def colorize_clusters(point_cloud: o3d.geometry.PointCloud, labels: np.ndarray) -> o3d.geometry.PointCloud:
    out = o3d.geometry.PointCloud(point_cloud)
    if labels.size == 0:
        return out
    max_label = labels.max()
    colors = np.zeros((labels.shape[0], 3), dtype=np.float64)
    if max_label >= 0:
        cmap = np.random.default_rng(42).random((max_label + 1, 3))
        for i, label in enumerate(labels):
            colors[i] = cmap[label] if label >= 0 else np.array([0.3, 0.3, 0.3])
    out.colors = o3d.utility.Vector3dVector(colors)
    return out


def main() -> None:
    args = parse_args()
    input_path = Path(args.input)
    if not input_path.exists():
        raise SystemExit(f"Input not found: {input_path}")

    pcd = o3d.io.read_point_cloud(str(input_path))
    print(f"Loaded points: {len(pcd.points)}")

    down = pcd.voxel_down_sample(voxel_size=args.voxel)
    down.estimate_normals(
        search_param=o3d.geometry.KDTreeSearchParamHybrid(radius=args.voxel * 4, max_nn=30)
    )
    print(f"Downsampled points: {len(down.points)}")

    plane_model, inliers = down.segment_plane(
        distance_threshold=args.plane_dist,
        ransac_n=3,
        num_iterations=1000,
    )
    print("Plane model:", plane_model)
    ground = down.select_by_index(inliers)
    objects = down.select_by_index(inliers, invert=True)

    labels = np.array(
        objects.cluster_dbscan(eps=args.eps, min_points=args.min_points, print_progress=False)
    )
    cluster_count = int(labels.max() + 1) if labels.size and labels.max() >= 0 else 0
    print(f"Object clusters: {cluster_count}")

    vis_geoms: list[o3d.geometry.Geometry] = []
    ground.paint_uniform_color([0.2, 0.7, 0.2])
    vis_geoms.append(ground)
    vis_geoms.append(colorize_clusters(objects, labels))

    for cluster_id in range(cluster_count):
        idx = np.where(labels == cluster_id)[0]
        cluster = objects.select_by_index(idx.tolist())
        if len(cluster.points) < max(8, args.min_points):
            continue
        obb = cluster.get_oriented_bounding_box()
        obb.color = (1.0, 0.2, 0.2)
        aabb = cluster.get_axis_aligned_bounding_box()
        aabb.color = (0.2, 0.6, 1.0)
        vis_geoms.extend([obb, aabb])
        print(
            f"Cluster {cluster_id}: center={np.round(obb.center, 3).tolist()}, extent={np.round(obb.extent, 3).tolist()}"
        )

    o3d.visualization.draw_geometries(vis_geoms, window_name="Point Cloud Practice")


if __name__ == "__main__":
    main()
